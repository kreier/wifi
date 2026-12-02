#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <esp_system.h>
#include <mbedtls/version.h>
#include <mbedtls/gcm.h>
#include <mbedtls/sha256.h>
#include <mbedtls/base64.h>
#include <vector>

class ConfigCrypto {
public:
    static constexpr size_t GCM_IV_LEN = 12;
    static constexpr size_t GCM_TAG_LEN = 16;

    static bool deriveKey(const String &deviceToken, uint8_t outKey[32]) {
        String material = String("kreier-wifi-config-v1:") + deviceToken;
        const unsigned char *buf = reinterpret_cast<const unsigned char *>(material.c_str());
        size_t len = material.length();
#if defined(MBEDTLS_VERSION_NUMBER) && MBEDTLS_VERSION_NUMBER >= 0x03000000
        return mbedtls_sha256(buf, len, outKey, 0) == 0;
#else
        return mbedtls_sha256_ret(buf, len, outKey, 0) == 0;
#endif
    }

    static bool base64Encode(const uint8_t *in, size_t inLen, String &outB64) {
        size_t outLen = 0;
        mbedtls_base64_encode(nullptr, 0, &outLen, in, inLen);
        if (outLen == 0) {
            outB64 = "";
            return inLen == 0;
        }
        std::vector<unsigned char> buf(outLen + 1, 0);
        size_t written = 0;
        if (mbedtls_base64_encode(buf.data(), buf.size(), &written, in, inLen) != 0) {
            return false;
        }
        buf[written] = '\0';
        outB64 = String(reinterpret_cast<const char *>(buf.data()));
        return true;
    }

    static bool base64Decode(const char *inB64, std::vector<uint8_t> &outBytes) {
        if (!inB64) return false;
        size_t inLen = strlen(inB64);
        if (inLen == 0) {
            outBytes.clear();
            return true;
        }
        size_t outLen = 0;
        int ret = mbedtls_base64_decode(nullptr, 0, &outLen,
                                        reinterpret_cast<const unsigned char *>(inB64), inLen);
        if (ret != MBEDTLS_ERR_BASE64_BUFFER_TOO_SMALL && ret != 0) {
            return false;
        }
        outBytes.assign(outLen + 1, 0);
        size_t written = 0;
        if (mbedtls_base64_decode(outBytes.data(), outBytes.size(), &written,
                                  reinterpret_cast<const unsigned char *>(inB64), inLen) != 0) {
            return false;
        }
        outBytes.resize(written);
        return true;
    }

    static bool encryptJson(const String &plaintext, const String &deviceToken, JsonObject outEnvelope) {
        uint8_t key[32];
        if (!deriveKey(deviceToken, key)) {
            memset(key, 0, sizeof(key));
            return false;
        }

        uint8_t iv[GCM_IV_LEN];
        esp_fill_random(iv, GCM_IV_LEN);

        size_t ptLen = plaintext.length();
        std::vector<uint8_t> ct(ptLen > 0 ? ptLen : 1, 0);
        uint8_t tag[GCM_TAG_LEN];

        mbedtls_gcm_context gcm;
        mbedtls_gcm_init(&gcm);
        bool ok = false;

        if (mbedtls_gcm_setkey(&gcm, MBEDTLS_CIPHER_ID_AES, key, 256) == 0) {
            int ret = mbedtls_gcm_crypt_and_tag(
                &gcm,
                MBEDTLS_GCM_ENCRYPT,
                ptLen,
                iv,
                GCM_IV_LEN,
                nullptr,
                0,
                reinterpret_cast<const unsigned char *>(plaintext.c_str()),
                ct.data(),
                GCM_TAG_LEN,
                tag
            );
            if (ret == 0) {
                String ivB64, ctB64, tagB64;
                if (base64Encode(iv, GCM_IV_LEN, ivB64) &&
                    base64Encode(ct.data(), ptLen, ctB64) &&
                    base64Encode(tag, GCM_TAG_LEN, tagB64)) {
                    outEnvelope["alg"] = "AES-256-GCM";
                    outEnvelope["iv"] = ivB64;
                    outEnvelope["ct"] = ctB64;
                    outEnvelope["tag"] = tagB64;
                    ok = true;
                }
            }
        }

        mbedtls_gcm_free(&gcm);
        memset(key, 0, sizeof(key));
        return ok;
    }

    static bool decryptJson(JsonObjectConst envelope, const String &deviceToken, String &outPlaintext) {
        const char *alg = envelope["alg"] | "";
        const char *ivB64 = envelope["iv"] | "";
        const char *ctB64 = envelope["ct"] | "";
        const char *tagB64 = envelope["tag"] | "";

        if (strcmp(alg, "AES-256-GCM") != 0 || strlen(ivB64) == 0 || strlen(tagB64) == 0) {
            return false;
        }

        std::vector<uint8_t> iv, ct, tag;
        if (!base64Decode(ivB64, iv) || !base64Decode(ctB64, ct) || !base64Decode(tagB64, tag)) {
            return false;
        }
        if (iv.size() != GCM_IV_LEN || tag.size() != GCM_TAG_LEN) {
            return false;
        }

        uint8_t key[32];
        if (!deriveKey(deviceToken, key)) {
            memset(key, 0, sizeof(key));
            return false;
        }

        std::vector<uint8_t> pt(ct.size() + 1, 0);
        mbedtls_gcm_context gcm;
        mbedtls_gcm_init(&gcm);
        bool ok = false;

        if (mbedtls_gcm_setkey(&gcm, MBEDTLS_CIPHER_ID_AES, key, 256) == 0) {
            int ret = mbedtls_gcm_auth_decrypt(
                &gcm,
                ct.size(),
                iv.data(),
                GCM_IV_LEN,
                nullptr,
                0,
                tag.data(),
                GCM_TAG_LEN,
                ct.data(),
                pt.data()
            );
            if (ret == 0) {
                pt[ct.size()] = '\0';
                outPlaintext = String(reinterpret_cast<const char *>(pt.data()));
                ok = true;
            }
        }

        mbedtls_gcm_free(&gcm);
        memset(key, 0, sizeof(key));
        return ok;
    }
};
