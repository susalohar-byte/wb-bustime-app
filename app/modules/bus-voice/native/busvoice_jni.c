// JNI bridge between the Kotlin module and tinyasr (https://github.com/dkaraush/tinyasr, Apache-2.0).
// One recogniser at a time; every call comes from the recording thread.
#include <jni.h>
#include <stdlib.h>
#include <string.h>
#include "tinyasr.h"

#define FN(name) Java_expo_modules_busvoice_TinyAsr_##name

static jstring err_or(JNIEnv *env, const char *err, const char *fallback) {
  return (*env)->NewStringUTF(env, err[0] ? err : fallback);
}

// returns the models handle, or 0 with the reason in out[0]
JNIEXPORT jlong JNICALL FN(load)(JNIEnv *env, jclass c, jstring asr, jstring vad, jint threads, jobjectArray out) {
  char err[512] = "";
  const char *a = (*env)->GetStringUTFChars(env, asr, NULL);
  const char *v = (*env)->GetStringUTFChars(env, vad, NULL);
  tinyasr_models *m = tinyasr_load_file(a, v, err, sizeof err);
  (*env)->ReleaseStringUTFChars(env, asr, a);
  (*env)->ReleaseStringUTFChars(env, vad, v);
  if (!m) {
    (*env)->SetObjectArrayElement(env, out, 0, err_or(env, err, "could not load the model"));
    return 0;
  }
  if (threads > 1) tinyasr_set_threads(m, (uint32_t)threads);
  return (jlong)(intptr_t)m;
}

JNIEXPORT void JNICALL FN(free)(JNIEnv *env, jclass c, jlong m) { tinyasr_free((tinyasr_models *)(intptr_t)m); }

// context: names the speaker is likely to say (the bus stands), to bias recognition towards them
JNIEXPORT jlong JNICALL FN(sessionNew)(JNIEnv *env, jclass c, jlong m, jstring lang, jstring context, jobjectArray out) {
  char err[512] = "";
  const char *l = (*env)->GetStringUTFChars(env, lang, NULL);
  tinyasr_session *s = tinyasr_session_new((tinyasr_models *)(intptr_t)m, l, NULL, 0, 0, err, sizeof err);
  (*env)->ReleaseStringUTFChars(env, lang, l);
  if (!s) {
    (*env)->SetObjectArrayElement(env, out, 0, err_or(env, err, "could not start listening"));
    return 0;
  }
  if (context) {
    const char *x = (*env)->GetStringUTFChars(env, context, NULL);
    if (x[0]) tinyasr_session_set_context(s, x, NULL, NULL, 0);
    (*env)->ReleaseStringUTFChars(env, context, x);
  }
  return (jlong)(intptr_t)s;
}

// the events are UTF-8 JSON; handed over as bytes because JNI strings are modified UTF-8
static jbyteArray bytes(JNIEnv *env, const char *s) {
  if (!s) return NULL;
  jsize n = (jsize)strlen(s);
  jbyteArray b = (*env)->NewByteArray(env, n);
  if (b) (*env)->SetByteArrayRegion(env, b, 0, n, (const jbyte *)s);
  return b;
}

JNIEXPORT jbyteArray JNICALL FN(push)(JNIEnv *env, jclass c, jlong s, jfloatArray pcm, jint n) {
  jfloat *p = (*env)->GetFloatArrayElements(env, pcm, NULL);
  const char *ev = tinyasr_session_push((tinyasr_session *)(intptr_t)s, p, (size_t)n);
  (*env)->ReleaseFloatArrayElements(env, pcm, p, JNI_ABORT);
  return bytes(env, ev);
}

JNIEXPORT jbyteArray JNICALL FN(finish)(JNIEnv *env, jclass c, jlong s) {
  return bytes(env, tinyasr_session_finish((tinyasr_session *)(intptr_t)s));
}

JNIEXPORT void JNICALL FN(sessionFree)(JNIEnv *env, jclass c, jlong s) { tinyasr_session_free((tinyasr_session *)(intptr_t)s); }
