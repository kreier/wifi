#pragma once

#include <Arduino.h>

enum class LedMode {
    OFF,
    SOLID_ON,
    BLINKING,
    FAST_BLINK,   // Soft-AP captive portal active
    SLOW_BLINK    // Routine cycle running
};

class LedController {
public:
    LedController(int8_t pin = -1)
        : _pin(pin), _rgbPin(-1), _mode(LedMode::OFF), _blinkIntervalMs(250), _lastToggle(0), _state(false), _activeLow(false),
          _initialized(false), _r(0), _g(24), _b(36) {}

    void setActiveLow(bool low) {
        _activeLow = low;
        if (_pin >= 0 || _rgbPin >= 0) {
            setOff();
        }
    }

    void setRgbPin(int8_t rgbPin) {
        if (_rgbPin >= 0 && _rgbPin != rgbPin) {
            writeRgb(0, 0, 0);
        }
        _rgbPin = rgbPin;
        if (_rgbPin >= 0) {
            writeRgb(0, 0, 0);
        }
    }

    void setColor(uint8_t r, uint8_t g, uint8_t b) {
        _r = r;
        _g = g;
        _b = b;
        if (_rgbPin >= 0 && _state) {
            writeRgb(_r, _g, _b);
        }
    }

    void setPin(int8_t pin) {
        if (_initialized && _pin >= 0 && _pin != pin && _rgbPin < 0) {
            setOff();
        }
        _pin = pin;
        if (_pin >= 0 && _rgbPin < 0) {
            pinMode(_pin, OUTPUT);
            _initialized = true;
            setOff();
        }
    }

    void begin() {
        if (_rgbPin >= 0) {
            _initialized = true;
            writeRgb(0, 0, 0);
        } else if (_pin >= 0) {
            pinMode(_pin, OUTPUT);
            _initialized = true;
            setOff();
        }
    }

    void setSolid(bool on) {
        _mode = on ? LedMode::SOLID_ON : LedMode::OFF;
        _state = on;
        applyOutput();
    }

    void setOff() {
        setSolid(false);
    }

    void setBlink(uint32_t intervalMs) {
        _mode = (intervalMs <= 250) ? LedMode::FAST_BLINK : LedMode::SLOW_BLINK;
        _blinkIntervalMs = intervalMs;
        _lastToggle = millis();
        _state = true;
        applyOutput();
    }

    void setBlinkRateHz(float hz) {
        _mode = LedMode::BLINKING;
        if (hz <= 0.0f) {
            _blinkIntervalMs = 500;
        } else {
            _blinkIntervalMs = (uint32_t)(1000.0f / (hz * 2.0f));
        }
        _lastToggle = millis();
        _state = true;
        applyOutput();
    }

    void update() {
        if (_pin < 0 && _rgbPin < 0) return;
        if (_mode == LedMode::BLINKING || _mode == LedMode::FAST_BLINK || _mode == LedMode::SLOW_BLINK) {
            uint32_t now = millis();
            if (now - _lastToggle >= _blinkIntervalMs) {
                _lastToggle = now;
                _state = !_state;
                applyOutput();
            }
        }
    }

    LedMode getMode() const {
        return _mode;
    }

private:
    void writeRgb(uint8_t r, uint8_t g, uint8_t b) {
#if defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || defined(CONFIG_IDF_TARGET_ESP32S3) || defined(TARGET_ESP32S3)
        if (_rgbPin >= 0) {
            rgbLedWrite((uint8_t)_rgbPin, r, g, b);
        }
#else
        (void)r; (void)g; (void)b;
#endif
    }

    void applyOutput() {
        if (_rgbPin >= 0) {
            if (_state) {
                writeRgb(_r, _g, _b);
            } else {
                writeRgb(0, 0, 0);
            }
        } else if (_pin >= 0) {
            digitalWrite(_pin, (_state ^ _activeLow) ? HIGH : LOW);
        }
    }

    int8_t _pin;
    int8_t _rgbPin;
    LedMode _mode;
    uint32_t _blinkIntervalMs;
    uint32_t _lastToggle;
    bool _state;
    bool _activeLow;
    bool _initialized;
    uint8_t _r, _g, _b;
};
