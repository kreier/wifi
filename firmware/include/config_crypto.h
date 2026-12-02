#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>

#if __has_include(<esp_random.h>)
#include <esp_random.h>
#else
#include <esp_system.h>
#endif

#if __has_include(<mbedtls/gcm.h>)
#define WIFI_CONFIG_USE_MBEDTLS_LEGACY 1
#include <mbedtls/version.h>
#include <mbedtls/gcm.h>
#include <mbedtls/sha256.h>
#elif __has_include(<psa/crypto.h>)
#define WIFI_CONFIG_USE_PSA_CRYPTO 1
#include <psa/crypto.h>
#else
#error "No supported AES-GCM crypto backend found (expected mbedtls/gcm.h or psa/crypto.h)"
#endif

class ConfigCrypto {
public:
    static constexpr size_t GCM_IV_LEN = 12;
    static constexpr size_t GCM_TAG_LEN = 16;

    static bool deriveKey(const String &deviceToken, uint8_t outKey[32]) {
        String material = String("kreier-wifi-config-v1:") + deviceToken;
        const uint8_t *buf = reinterpret_cast<const uint8_t *>(material.c_str());
        size_t len = material.length();
#if defined(WIFI_CONFIG_USE_PSA_CRYPTO)
        if (psa_crypto_init() != PSA_SUCCESS) {
            return false;
        }
        size_t hashLen = 0;
        return psa_hash_compute(PSA_ALG_SHA_256, buf, len, outKey, 32, &hashLen) == PSA_SUCCESS && hashLen == 32;
#else
#if defined(MBEDTLS_VERSION_NUMBER) && MBEDTLS_VERSION_NUMBER >= 0x03000000
        return mbedtls_sha256(buf, len, outKey, 0) == 0;
#else
        return mbedtls_sha256_ret(buf, len, outKey, 0) == 0;
#endif
#endif
    }

    static bool base64Encode(const uint8_t *in, size_t inLen, String &outB64) {
        static const char kB64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        outB64 = "";
        if (inLen == 0) return true;
        outB64.reserve(((inLen + 2) / 3) * 4);
        size_t i = 0;
        while (i < inLen) {
            uint32_t octetA = i < inLen ? in[i++] : 0;
            uint32_t octetB = i < inLen ? in[i++] : 0;
            uint32_t octetC = i < inLen ? in[i++] : 0;
            uint32_t triple = (octetA << 16) | (octetB << 8) | octetC;
            outB64 += kB64[(triple >> 18) & 0x3F];
            outB64 += kB64[(triple >> 12) & 0x3F];
            outB64 += kB64[(triple >> 6) & 0x3F];
            outB64 += kB64[triple & 0x3F];
        }
        size_t mod = inLen % 3;
        if (mod == 1) {
            outB64.setCharAt(outB64.length() - 2, '=');
            outB64.setCharAt(outB64.length() - 1, '=');
        } else if (mod == 2) {
            outB64.setCharAt(outB64.length() - 1, '=');
        }
        return true;
    }

    static int8_t b64Val(char c) {
        if (c >= 'A' && c <= 'Z') return c - 'A';
        if (c >= 'a' && c <= 'z') return c - 'a' + 26;
        if (c >= '0' && c <= '9') return c - '0' + 52;
        if (c == '+') return 62;
        if (c == '/') return 63;
        return -1;
    }

    static bool base64Decode(const char *inB64, std::vector<uint8_t> &outBytes) {
        outBytes.clear();
        if (!inB64) return false;
        size_t inLen = strlen(inB64);
        if (inLen == 0) return true;
        outBytes.reserve((inLen / 4) * 3);
        uint32_t val = 0;
        int valb = -8;
        for (size_t i = 0; i < inLen; i++) {
            char c = inB64[i];
            if (c == '=' || c == '\r' || c == '\n' || c == ' ') continue;
            int8_t d = b64Val(c);
            if (d < 0) return false;
            val = (val << 6) | (uint32_t)d;
            valb += 6;
            if (valb >= 0) {
                outBytes.push_back((uint8_t)((val >> valb) & 0xFF));
                valb -= 8;
            }
        }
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
        bool ok = false;
        String ivB64, ctB64, tagB64;

#if defined(WIFI_CONFIG_USE_PSA_CRYPTO)
        psa_key_attributes_t attr = PSA_KEY_ATTRIBUTES_INIT;
        psa_set_key_usage_flags(&attr, PSA_KEY_USAGE_ENCRYPT);
        psa_set_key_algorithm(&attr, PSA_ALG_GCM);
        psa_set_key_type(&attr, PSA_KEY_TYPE_AES);
        psa_set_key_bits(&attr, 256);

        psa_key_id_t keyId = 0;
        if (psa_import_key(&attr, key, 32, &keyId) == PSA_SUCCESS) {
            size_t bufSize = PSA_AEAD_ENCRYPT_OUTPUT_SIZE(PSA_KEY_TYPE_AES, PSA_ALG_GCM, ptLen);
            std::vector<uint8_t> ctAndTag(bufSize, 0);
            size_t outLen = 0;
            psa_status_t st = psa_aead_encrypt(
                keyId,
                PSA_ALG_GCM,
                iv,
                GCM_IV_LEN,
                nullptr,
                0,
                reinterpret_cast<const uint8_t *>(plaintext.c_str()),
                ptLen,
                ctAndTag.data(),
                ctAndTag.size(),
                &outLen
            );
            psa_destroy_key(keyId);
            if (st == PSA_SUCCESS && outLen == ptLen + GCM_TAG_LEN) {
                if (base64Encode(iv, GCM_IV_LEN, ivB64) &&
                    base64Encode(ctAndTag.data(), ptLen, ctB64) &&
                    base64Encode(ctAndTag.data() + ptLen, GCM_TAG_LEN, tagB64)) {
                    outEnvelope["alg"] = "AES-256-GCM";
                    outEnvelope["iv"] = ivB64;
                    outEnvelope["ct"] = ctB64;
                    outEnvelope["tag"] = tagB64;
                    ok = true;
                }
            }
        }
#else
        std::vector<uint8_t> ct(ptLen > 0 ? ptLen : 1, 0);
        uint8_t tag[GCM_TAG_LEN];

        mbedtls_gcm_context gcm;
        mbedtls_gcm_init(&gcm);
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
#endif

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
        bool ok = false;

#if defined(WIFI_CONFIG_USE_PSA_CRYPTO)
        psa_key_attributes_t attr = PSA_KEY_ATTRIBUTES_INIT;
        psa_set_key_usage_flags(&attr, PSA_KEY_USAGE_DECRYPT);
        psa_set_key_algorithm(&attr, PSA_ALG_GCM);
        psa_set_key_type(&attr, PSA_KEY_TYPE_AES);
        psa_set_key_bits(&attr, 256);

        psa_key_id_t keyId = 0;
        if (psa_import_key(&attr, key, 32, &keyId) == PSA_SUCCESS) {
            std::vector<uint8_t> ctAndTag(ct.size() + GCM_TAG_LEN);
            if (!ct.empty()) {
                memcpy(ctAndTag.data(), ct.data(), ct.size());
            }
            memcpy(ctAndTag.data() + ct.size(), tag.data(), GCM_TAG_LEN);

            size_t outLen = 0;
            psa_status_t st = psa_aead_decrypt(
                keyId,
                PSA_ALG_GCM,
                iv.data(),
                GCM_IV_LEN,
                nullptr,
                0,
                ctAndTag.data(),
                ctAndTag.size(),
                pt.data(),
                ct.size() > 0 ? ct.size() : 1,
                &outLen
            );
            psa_destroy_key(keyId);
            if (st == PSA_SUCCESS) {
                pt[outLen] = '\0';
                outPlaintext = String(reinterpret_cast<const char *>(pt.data()));
                ok = true;
            }
        }
#else
        mbedtls_gcm_context gcm;
        mbedtls_gcm_init(&gcm);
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
#endif

        memset(key, 0, sizeof(key));
        return ok;
    }
};
