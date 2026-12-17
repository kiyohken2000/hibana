// Android の Kotlin（IrodoriCpuModule.kt）から bridge.h を呼ぶ JNI の口。
#include <jni.h>

#include <string>

#include "bridge.h"

namespace {

std::string utf8(JNIEnv * env, jstring s) {
    if (!s) return "";
    const char * chars = env->GetStringUTFChars(s, nullptr);
    std::string out(chars ? chars : "");
    if (chars) env->ReleaseStringUTFChars(s, chars);
    return out;
}

// 成功なら結果の JSON、失敗なら IllegalStateException を投げる
jstring finish(JNIEnv * env, char * result, char * error, const char * fallback) {
    if (result) {
        jstring out = env->NewStringUTF(result);
        irodori_free_string(result);
        return out;
    }
    jclass cls = env->FindClass("java/lang/IllegalStateException");
    env->ThrowNew(cls, error ? error : fallback);
    irodori_free_string(error);
    return nullptr;
}

}  // namespace

extern "C" JNIEXPORT jlong JNICALL Java_net_votepurchase_hibana_irodoricpu_IrodoriNative_open(JNIEnv * env, jclass, jstring path, jint threads, jboolean low_memory) {
    char * error = nullptr;
    irodori_engine * engine = irodori_open(utf8(env, path).c_str(), threads, low_memory ? 1 : 0, &error);
    if (!engine) {
        finish(env, nullptr, error, "irodori: could not open the model");
        return 0;
    }
    return reinterpret_cast<jlong>(engine);
}

extern "C" JNIEXPORT jstring JNICALL Java_net_votepurchase_hibana_irodoricpu_IrodoriNative_info(JNIEnv * env, jclass, jlong engine) {
    return finish(env, irodori_info(reinterpret_cast<irodori_engine *>(engine)), nullptr, "irodori: the engine is closed");
}

extern "C" JNIEXPORT jstring JNICALL Java_net_votepurchase_hibana_irodoricpu_IrodoriNative_say(JNIEnv * env, jclass, jlong engine, jstring options, jstring out) {
    char * error = nullptr;
    char * result = irodori_say(reinterpret_cast<irodori_engine *>(engine), utf8(env, options).c_str(), utf8(env, out).c_str(), &error);
    return finish(env, result, error, "irodori: synthesis failed");
}

extern "C" JNIEXPORT void JNICALL Java_net_votepurchase_hibana_irodoricpu_IrodoriNative_cancel(JNIEnv *, jclass, jlong engine) {
    irodori_cancel(reinterpret_cast<irodori_engine *>(engine));
}

extern "C" JNIEXPORT void JNICALL Java_net_votepurchase_hibana_irodoricpu_IrodoriNative_close(JNIEnv *, jclass, jlong engine) {
    irodori_close(reinterpret_cast<irodori_engine *>(engine));
}
