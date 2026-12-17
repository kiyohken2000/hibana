// cpp/bridge.h と同じ内容（Swift から見えるよう、pod の中に置いている）。変えるときは両方を直す。
// 結果とエラーは JSON の文字列で返す（呼んだ側が irodori_free_string で解放する）。
#pragma once

#ifdef __cplusplus
extern "C" {
#endif

typedef struct irodori_engine irodori_engine;

// モデル（GGUF）を開く。threads が 0 なら性能コアの数。失敗したら NULL を返し、*error に理由の文字列を入れる。
irodori_engine * irodori_open(const char * model_path, int threads, int low_memory, char ** error);

// 開いたモデルの情報（kernels、threads、sampleRate、caption の可否、decoders）を JSON で返す。
char * irodori_info(irodori_engine * engine);

// options_json は {"text": "...", "voice_caption": "...", "seed": 1, ...} の形（text 以外は irodori-cpu の
// リクエストのオプション）。out_path に 48 kHz、16 bit の WAV を書き、かかった時間などを JSON で返す。
// 失敗したら NULL を返し、*error に理由を入れる。
char * irodori_say(irodori_engine * engine, const char * options_json, const char * out_path, char ** error);

// 進んでいる irodori_say を止める（どのスレッドから呼んでもよい）。
void irodori_cancel(irodori_engine * engine);

void irodori_close(irodori_engine * engine);
void irodori_free_string(char * s);

#ifdef __cplusplus
}
#endif
