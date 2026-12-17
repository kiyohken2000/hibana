// irodori-cpu の say コマンド（vendor/irodori-cpu の tools/serve.cpp の say_command）と同じ手順を、C の関数にしたもの。
#include "bridge.h"

#include <sys/resource.h>

#include <atomic>
#include <chrono>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

#include "gguf.h"
#include "json.h"
#include "kernels.h"
#include "options.h"
#include "speaking.h"
#include "synthesizer.h"
#include "wav.h"

using namespace irodori;

struct irodori_engine {
    std::unique_ptr<Gguf> model;
    std::unique_ptr<Synthesizer> synth;
    std::unique_ptr<Options> options;
    Kernels kernels;
    std::string kernels_why;
    std::mutex busy;
    std::atomic<bool> cancelled{false};
};

namespace {

char * copy_string(const std::string & s) {
    char * out = static_cast<char *>(std::malloc(s.size() + 1));
    if (out) std::memcpy(out, s.c_str(), s.size() + 1);
    return out;
}

void set_error(char ** error, const std::string & message) {
    if (error) *error = copy_string(message);
}

// このプロセスがこれまでに使ったメモリの最大（バイト）。Apple はバイト、Linux（Android）は KB で返す。
double peak_bytes() {
    struct rusage usage {};
    if (getrusage(RUSAGE_SELF, &usage) != 0) return -1;
#if defined(__APPLE__)
    return (double) usage.ru_maxrss;
#else
    return (double) usage.ru_maxrss * 1024.0;
#endif
}

std::string number(double v) {
    char buf[64];
    std::snprintf(buf, sizeof buf, "%.4f", v);
    return buf;
}

}  // namespace

extern "C" irodori_engine * irodori_open(const char * model_path, int threads, int low_memory, char ** error) {
    try {
        if (low_memory) configure_low_memory_allocator();
        if (threads > 0) set_threads(threads);
        // say と serve の既定と同じ: DiT と codec の積は int8、attention は f32
        const Precisions precision{Precision::Int8, Precision::Int8, Precision::F32};
        auto engine = std::make_unique<irodori_engine>();
        const char * why = nullptr;
        engine->kernels = select_kernels(precision, &why);
        engine->kernels_why = why ? why : "";
        engine->model = std::make_unique<Gguf>(model_path);
        engine->synth = std::make_unique<Synthesizer>(*engine->model, engine->kernels, precision, low_memory != 0);
        engine->synth->release_speaker_encoder();
        engine->options = std::make_unique<Options>(*engine->model, *engine->synth);
        return engine.release();
    } catch (const std::exception & e) {
        set_error(error, e.what());
        return nullptr;
    }
}

extern "C" char * irodori_info(irodori_engine * engine) {
    if (!engine) return nullptr;
    std::string decoders = "[";
    for (size_t i = 0; i < engine->synth->decoders().size(); i++) {
        if (i) decoders += ",";
        decoders += json_string(engine->synth->decoders()[i]);
    }
    decoders += "]";
    const std::string json = std::string("{\"kernels\":") + json_string(engine->kernels.name) + ",\"kernelsWhy\":" + json_string(engine->kernels_why) +
        ",\"threads\":" + std::to_string(irodori::threads()) + ",\"threadsWhy\":" + json_string(threads_reason()) +
        ",\"sampleRate\":" + std::to_string(engine->synth->sample_rate()) + ",\"caption\":" + (engine->synth->has_caption() ? "true" : "false") +
        ",\"decoders\":" + decoders + ",\"peakBytes\":" + number(peak_bytes()) + "}";
    return copy_string(json);
}

extern "C" char * irodori_say(irodori_engine * engine, const char * options_json, const char * out_path, char ** error) {
    if (!engine) {
        set_error(error, "irodori: the engine is closed");
        return nullptr;
    }
    std::lock_guard<std::mutex> lock(engine->busy);
    engine->cancelled = false;
    try {
        Values values = parse_flat_object(options_json ? options_json : "{}");
        const auto text_it = values.find("text");
        if (text_it == values.end() || !std::holds_alternative<std::string>(text_it->second)) throw std::runtime_error("irodori: text is missing");
        const std::string text = std::get<std::string>(text_it->second);
        values.erase(text_it);
        Request r = engine->options->request(text, values, 0);
        r.cancelled = [engine] { return engine->cancelled.load(); };

        std::vector<float> samples;
        const auto started = std::chrono::steady_clock::now();
        double first_audio = -1;
        const Spoken spoken = speak_text(*engine->synth, r, text, Voice{}, true, Split::Refused, [&](const float * s, int64_t n) {
            if (first_audio < 0) first_audio = std::chrono::duration<double>(std::chrono::steady_clock::now() - started).count();
            samples.insert(samples.end(), s, s + n);
        });
        const double wall = std::chrono::duration<double>(std::chrono::steady_clock::now() - started).count();
        if (spoken.cancelled) throw std::runtime_error("irodori: cancelled");
        write_wav(out_path, samples, engine->synth->sample_rate());

        const Synthesizer::Result & t = spoken.totals;
        const double seconds = (double) samples.size() / engine->synth->sample_rate();
        const std::string json = std::string("{\"audioSeconds\":") + number(seconds) + ",\"wallSeconds\":" + number(wall) +
            ",\"firstAudioSeconds\":" + number(first_audio) + ",\"textSeconds\":" + number(t.text_seconds) +
            ",\"samplingSeconds\":" + number(t.sampling_seconds) + ",\"codecSeconds\":" + number(t.codec_seconds) +
            ",\"rtfx\":" + number(wall > 0 ? seconds / wall : 0) + ",\"requests\":" + std::to_string(spoken.requests) +
            ",\"peakBytes\":" + number(peak_bytes()) + "}";
        return copy_string(json);
    } catch (const std::exception & e) {
        set_error(error, e.what());
        return nullptr;
    }
}

extern "C" void irodori_cancel(irodori_engine * engine) {
    if (engine) engine->cancelled = true;
}

extern "C" void irodori_close(irodori_engine * engine) {
    if (!engine) return;
    engine->cancelled = true;
    { std::lock_guard<std::mutex> lock(engine->busy); }
    delete engine;
}

extern "C" void irodori_free_string(char * s) { std::free(s); }
