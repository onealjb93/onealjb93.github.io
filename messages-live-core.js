(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod2) => function __require() {
    try {
      return mod2 || (0, cb[__getOwnPropNames(cb)[0]])((mod2 = { exports: {} }).exports, mod2), mod2.exports;
    } catch (e) {
      throw mod2 = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod2, isNodeMode, target) => (target = mod2 != null ? __create(__getProtoOf(mod2)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod2 || !mod2.__esModule ? __defProp(target, "default", { value: mod2, enumerable: true }) : target,
    mod2
  ));

  // mock-app/node_modules/qrcode/lib/can-promise.js
  var require_can_promise = __commonJS({
    "mock-app/node_modules/qrcode/lib/can-promise.js"(exports, module) {
      module.exports = function() {
        return typeof Promise === "function" && Promise.prototype && Promise.prototype.then;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/utils.js
  var require_utils = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/utils.js"(exports) {
      var toSJISFunction;
      var CODEWORDS_COUNT = [
        0,
        // Not used
        26,
        44,
        70,
        100,
        134,
        172,
        196,
        242,
        292,
        346,
        404,
        466,
        532,
        581,
        655,
        733,
        815,
        901,
        991,
        1085,
        1156,
        1258,
        1364,
        1474,
        1588,
        1706,
        1828,
        1921,
        2051,
        2185,
        2323,
        2465,
        2611,
        2761,
        2876,
        3034,
        3196,
        3362,
        3532,
        3706
      ];
      exports.getSymbolSize = function getSymbolSize(version) {
        if (!version) throw new Error('"version" cannot be null or undefined');
        if (version < 1 || version > 40) throw new Error('"version" should be in range from 1 to 40');
        return version * 4 + 17;
      };
      exports.getSymbolTotalCodewords = function getSymbolTotalCodewords(version) {
        return CODEWORDS_COUNT[version];
      };
      exports.getBCHDigit = function(data) {
        let digit = 0;
        while (data !== 0) {
          digit++;
          data >>>= 1;
        }
        return digit;
      };
      exports.setToSJISFunction = function setToSJISFunction(f) {
        if (typeof f !== "function") {
          throw new Error('"toSJISFunc" is not a valid function.');
        }
        toSJISFunction = f;
      };
      exports.isKanjiModeEnabled = function() {
        return typeof toSJISFunction !== "undefined";
      };
      exports.toSJIS = function toSJIS(kanji) {
        return toSJISFunction(kanji);
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/error-correction-level.js
  var require_error_correction_level = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/error-correction-level.js"(exports) {
      exports.L = { bit: 1 };
      exports.M = { bit: 0 };
      exports.Q = { bit: 3 };
      exports.H = { bit: 2 };
      function fromString(string) {
        if (typeof string !== "string") {
          throw new Error("Param is not a string");
        }
        const lcStr = string.toLowerCase();
        switch (lcStr) {
          case "l":
          case "low":
            return exports.L;
          case "m":
          case "medium":
            return exports.M;
          case "q":
          case "quartile":
            return exports.Q;
          case "h":
          case "high":
            return exports.H;
          default:
            throw new Error("Unknown EC Level: " + string);
        }
      }
      exports.isValid = function isValid(level) {
        return level && typeof level.bit !== "undefined" && level.bit >= 0 && level.bit < 4;
      };
      exports.from = function from(value, defaultValue) {
        if (exports.isValid(value)) {
          return value;
        }
        try {
          return fromString(value);
        } catch (e) {
          return defaultValue;
        }
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/bit-buffer.js
  var require_bit_buffer = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/bit-buffer.js"(exports, module) {
      function BitBuffer() {
        this.buffer = [];
        this.length = 0;
      }
      BitBuffer.prototype = {
        get: function(index) {
          const bufIndex = Math.floor(index / 8);
          return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) === 1;
        },
        put: function(num, length) {
          for (let i = 0; i < length; i++) {
            this.putBit((num >>> length - i - 1 & 1) === 1);
          }
        },
        getLengthInBits: function() {
          return this.length;
        },
        putBit: function(bit) {
          const bufIndex = Math.floor(this.length / 8);
          if (this.buffer.length <= bufIndex) {
            this.buffer.push(0);
          }
          if (bit) {
            this.buffer[bufIndex] |= 128 >>> this.length % 8;
          }
          this.length++;
        }
      };
      module.exports = BitBuffer;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/bit-matrix.js
  var require_bit_matrix = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/bit-matrix.js"(exports, module) {
      function BitMatrix(size) {
        if (!size || size < 1) {
          throw new Error("BitMatrix size must be defined and greater than 0");
        }
        this.size = size;
        this.data = new Uint8Array(size * size);
        this.reservedBit = new Uint8Array(size * size);
      }
      BitMatrix.prototype.set = function(row, col, value, reserved) {
        const index = row * this.size + col;
        this.data[index] = value;
        if (reserved) this.reservedBit[index] = true;
      };
      BitMatrix.prototype.get = function(row, col) {
        return this.data[row * this.size + col];
      };
      BitMatrix.prototype.xor = function(row, col, value) {
        this.data[row * this.size + col] ^= value;
      };
      BitMatrix.prototype.isReserved = function(row, col) {
        return this.reservedBit[row * this.size + col];
      };
      module.exports = BitMatrix;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/alignment-pattern.js
  var require_alignment_pattern = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/alignment-pattern.js"(exports) {
      var getSymbolSize = require_utils().getSymbolSize;
      exports.getRowColCoords = function getRowColCoords(version) {
        if (version === 1) return [];
        const posCount = Math.floor(version / 7) + 2;
        const size = getSymbolSize(version);
        const intervals = size === 145 ? 26 : Math.ceil((size - 13) / (2 * posCount - 2)) * 2;
        const positions = [size - 7];
        for (let i = 1; i < posCount - 1; i++) {
          positions[i] = positions[i - 1] - intervals;
        }
        positions.push(6);
        return positions.reverse();
      };
      exports.getPositions = function getPositions(version) {
        const coords = [];
        const pos = exports.getRowColCoords(version);
        const posLength = pos.length;
        for (let i = 0; i < posLength; i++) {
          for (let j = 0; j < posLength; j++) {
            if (i === 0 && j === 0 || // top-left
            i === 0 && j === posLength - 1 || // bottom-left
            i === posLength - 1 && j === 0) {
              continue;
            }
            coords.push([pos[i], pos[j]]);
          }
        }
        return coords;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/finder-pattern.js
  var require_finder_pattern = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/finder-pattern.js"(exports) {
      var getSymbolSize = require_utils().getSymbolSize;
      var FINDER_PATTERN_SIZE = 7;
      exports.getPositions = function getPositions(version) {
        const size = getSymbolSize(version);
        return [
          // top-left
          [0, 0],
          // top-right
          [size - FINDER_PATTERN_SIZE, 0],
          // bottom-left
          [0, size - FINDER_PATTERN_SIZE]
        ];
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/mask-pattern.js
  var require_mask_pattern = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/mask-pattern.js"(exports) {
      exports.Patterns = {
        PATTERN000: 0,
        PATTERN001: 1,
        PATTERN010: 2,
        PATTERN011: 3,
        PATTERN100: 4,
        PATTERN101: 5,
        PATTERN110: 6,
        PATTERN111: 7
      };
      var PenaltyScores = {
        N1: 3,
        N2: 3,
        N3: 40,
        N4: 10
      };
      exports.isValid = function isValid(mask) {
        return mask != null && mask !== "" && !isNaN(mask) && mask >= 0 && mask <= 7;
      };
      exports.from = function from(value) {
        return exports.isValid(value) ? parseInt(value, 10) : void 0;
      };
      exports.getPenaltyN1 = function getPenaltyN1(data) {
        const size = data.size;
        let points = 0;
        let sameCountCol = 0;
        let sameCountRow = 0;
        let lastCol = null;
        let lastRow = null;
        for (let row = 0; row < size; row++) {
          sameCountCol = sameCountRow = 0;
          lastCol = lastRow = null;
          for (let col = 0; col < size; col++) {
            let module2 = data.get(row, col);
            if (module2 === lastCol) {
              sameCountCol++;
            } else {
              if (sameCountCol >= 5) points += PenaltyScores.N1 + (sameCountCol - 5);
              lastCol = module2;
              sameCountCol = 1;
            }
            module2 = data.get(col, row);
            if (module2 === lastRow) {
              sameCountRow++;
            } else {
              if (sameCountRow >= 5) points += PenaltyScores.N1 + (sameCountRow - 5);
              lastRow = module2;
              sameCountRow = 1;
            }
          }
          if (sameCountCol >= 5) points += PenaltyScores.N1 + (sameCountCol - 5);
          if (sameCountRow >= 5) points += PenaltyScores.N1 + (sameCountRow - 5);
        }
        return points;
      };
      exports.getPenaltyN2 = function getPenaltyN2(data) {
        const size = data.size;
        let points = 0;
        for (let row = 0; row < size - 1; row++) {
          for (let col = 0; col < size - 1; col++) {
            const last = data.get(row, col) + data.get(row, col + 1) + data.get(row + 1, col) + data.get(row + 1, col + 1);
            if (last === 4 || last === 0) points++;
          }
        }
        return points * PenaltyScores.N2;
      };
      exports.getPenaltyN3 = function getPenaltyN3(data) {
        const size = data.size;
        let points = 0;
        let bitsCol = 0;
        let bitsRow = 0;
        for (let row = 0; row < size; row++) {
          bitsCol = bitsRow = 0;
          for (let col = 0; col < size; col++) {
            bitsCol = bitsCol << 1 & 2047 | data.get(row, col);
            if (col >= 10 && (bitsCol === 1488 || bitsCol === 93)) points++;
            bitsRow = bitsRow << 1 & 2047 | data.get(col, row);
            if (col >= 10 && (bitsRow === 1488 || bitsRow === 93)) points++;
          }
        }
        return points * PenaltyScores.N3;
      };
      exports.getPenaltyN4 = function getPenaltyN4(data) {
        let darkCount = 0;
        const modulesCount = data.data.length;
        for (let i = 0; i < modulesCount; i++) darkCount += data.data[i];
        const k = Math.abs(Math.ceil(darkCount * 100 / modulesCount / 5) - 10);
        return k * PenaltyScores.N4;
      };
      function getMaskAt(maskPattern, i, j) {
        switch (maskPattern) {
          case exports.Patterns.PATTERN000:
            return (i + j) % 2 === 0;
          case exports.Patterns.PATTERN001:
            return i % 2 === 0;
          case exports.Patterns.PATTERN010:
            return j % 3 === 0;
          case exports.Patterns.PATTERN011:
            return (i + j) % 3 === 0;
          case exports.Patterns.PATTERN100:
            return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
          case exports.Patterns.PATTERN101:
            return i * j % 2 + i * j % 3 === 0;
          case exports.Patterns.PATTERN110:
            return (i * j % 2 + i * j % 3) % 2 === 0;
          case exports.Patterns.PATTERN111:
            return (i * j % 3 + (i + j) % 2) % 2 === 0;
          default:
            throw new Error("bad maskPattern:" + maskPattern);
        }
      }
      exports.applyMask = function applyMask(pattern, data) {
        const size = data.size;
        for (let col = 0; col < size; col++) {
          for (let row = 0; row < size; row++) {
            if (data.isReserved(row, col)) continue;
            data.xor(row, col, getMaskAt(pattern, row, col));
          }
        }
      };
      exports.getBestMask = function getBestMask(data, setupFormatFunc) {
        const numPatterns = Object.keys(exports.Patterns).length;
        let bestPattern = 0;
        let lowerPenalty = Infinity;
        for (let p = 0; p < numPatterns; p++) {
          setupFormatFunc(p);
          exports.applyMask(p, data);
          const penalty = exports.getPenaltyN1(data) + exports.getPenaltyN2(data) + exports.getPenaltyN3(data) + exports.getPenaltyN4(data);
          exports.applyMask(p, data);
          if (penalty < lowerPenalty) {
            lowerPenalty = penalty;
            bestPattern = p;
          }
        }
        return bestPattern;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/error-correction-code.js
  var require_error_correction_code = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/error-correction-code.js"(exports) {
      var ECLevel = require_error_correction_level();
      var EC_BLOCKS_TABLE = [
        // L  M  Q  H
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        2,
        2,
        1,
        2,
        2,
        4,
        1,
        2,
        4,
        4,
        2,
        4,
        4,
        4,
        2,
        4,
        6,
        5,
        2,
        4,
        6,
        6,
        2,
        5,
        8,
        8,
        4,
        5,
        8,
        8,
        4,
        5,
        8,
        11,
        4,
        8,
        10,
        11,
        4,
        9,
        12,
        16,
        4,
        9,
        16,
        16,
        6,
        10,
        12,
        18,
        6,
        10,
        17,
        16,
        6,
        11,
        16,
        19,
        6,
        13,
        18,
        21,
        7,
        14,
        21,
        25,
        8,
        16,
        20,
        25,
        8,
        17,
        23,
        25,
        9,
        17,
        23,
        34,
        9,
        18,
        25,
        30,
        10,
        20,
        27,
        32,
        12,
        21,
        29,
        35,
        12,
        23,
        34,
        37,
        12,
        25,
        34,
        40,
        13,
        26,
        35,
        42,
        14,
        28,
        38,
        45,
        15,
        29,
        40,
        48,
        16,
        31,
        43,
        51,
        17,
        33,
        45,
        54,
        18,
        35,
        48,
        57,
        19,
        37,
        51,
        60,
        19,
        38,
        53,
        63,
        20,
        40,
        56,
        66,
        21,
        43,
        59,
        70,
        22,
        45,
        62,
        74,
        24,
        47,
        65,
        77,
        25,
        49,
        68,
        81
      ];
      var EC_CODEWORDS_TABLE = [
        // L  M  Q  H
        7,
        10,
        13,
        17,
        10,
        16,
        22,
        28,
        15,
        26,
        36,
        44,
        20,
        36,
        52,
        64,
        26,
        48,
        72,
        88,
        36,
        64,
        96,
        112,
        40,
        72,
        108,
        130,
        48,
        88,
        132,
        156,
        60,
        110,
        160,
        192,
        72,
        130,
        192,
        224,
        80,
        150,
        224,
        264,
        96,
        176,
        260,
        308,
        104,
        198,
        288,
        352,
        120,
        216,
        320,
        384,
        132,
        240,
        360,
        432,
        144,
        280,
        408,
        480,
        168,
        308,
        448,
        532,
        180,
        338,
        504,
        588,
        196,
        364,
        546,
        650,
        224,
        416,
        600,
        700,
        224,
        442,
        644,
        750,
        252,
        476,
        690,
        816,
        270,
        504,
        750,
        900,
        300,
        560,
        810,
        960,
        312,
        588,
        870,
        1050,
        336,
        644,
        952,
        1110,
        360,
        700,
        1020,
        1200,
        390,
        728,
        1050,
        1260,
        420,
        784,
        1140,
        1350,
        450,
        812,
        1200,
        1440,
        480,
        868,
        1290,
        1530,
        510,
        924,
        1350,
        1620,
        540,
        980,
        1440,
        1710,
        570,
        1036,
        1530,
        1800,
        570,
        1064,
        1590,
        1890,
        600,
        1120,
        1680,
        1980,
        630,
        1204,
        1770,
        2100,
        660,
        1260,
        1860,
        2220,
        720,
        1316,
        1950,
        2310,
        750,
        1372,
        2040,
        2430
      ];
      exports.getBlocksCount = function getBlocksCount(version, errorCorrectionLevel) {
        switch (errorCorrectionLevel) {
          case ECLevel.L:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 0];
          case ECLevel.M:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 1];
          case ECLevel.Q:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 2];
          case ECLevel.H:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 3];
          default:
            return void 0;
        }
      };
      exports.getTotalCodewordsCount = function getTotalCodewordsCount(version, errorCorrectionLevel) {
        switch (errorCorrectionLevel) {
          case ECLevel.L:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 0];
          case ECLevel.M:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 1];
          case ECLevel.Q:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 2];
          case ECLevel.H:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 3];
          default:
            return void 0;
        }
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/galois-field.js
  var require_galois_field = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/galois-field.js"(exports) {
      var EXP_TABLE = new Uint8Array(512);
      var LOG_TABLE = new Uint8Array(256);
      (function initTables() {
        let x = 1;
        for (let i = 0; i < 255; i++) {
          EXP_TABLE[i] = x;
          LOG_TABLE[x] = i;
          x <<= 1;
          if (x & 256) {
            x ^= 285;
          }
        }
        for (let i = 255; i < 512; i++) {
          EXP_TABLE[i] = EXP_TABLE[i - 255];
        }
      })();
      exports.log = function log(n) {
        if (n < 1) throw new Error("log(" + n + ")");
        return LOG_TABLE[n];
      };
      exports.exp = function exp(n) {
        return EXP_TABLE[n];
      };
      exports.mul = function mul3(x, y) {
        if (x === 0 || y === 0) return 0;
        return EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/polynomial.js
  var require_polynomial = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/polynomial.js"(exports) {
      var GF = require_galois_field();
      exports.mul = function mul3(p1, p2) {
        const coeff = new Uint8Array(p1.length + p2.length - 1);
        for (let i = 0; i < p1.length; i++) {
          for (let j = 0; j < p2.length; j++) {
            coeff[i + j] ^= GF.mul(p1[i], p2[j]);
          }
        }
        return coeff;
      };
      exports.mod = function mod2(divident, divisor) {
        let result = new Uint8Array(divident);
        while (result.length - divisor.length >= 0) {
          const coeff = result[0];
          for (let i = 0; i < divisor.length; i++) {
            result[i] ^= GF.mul(divisor[i], coeff);
          }
          let offset = 0;
          while (offset < result.length && result[offset] === 0) offset++;
          result = result.slice(offset);
        }
        return result;
      };
      exports.generateECPolynomial = function generateECPolynomial(degree) {
        let poly = new Uint8Array([1]);
        for (let i = 0; i < degree; i++) {
          poly = exports.mul(poly, new Uint8Array([1, GF.exp(i)]));
        }
        return poly;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/reed-solomon-encoder.js
  var require_reed_solomon_encoder = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/reed-solomon-encoder.js"(exports, module) {
      var Polynomial = require_polynomial();
      function ReedSolomonEncoder(degree) {
        this.genPoly = void 0;
        this.degree = degree;
        if (this.degree) this.initialize(this.degree);
      }
      ReedSolomonEncoder.prototype.initialize = function initialize(degree) {
        this.degree = degree;
        this.genPoly = Polynomial.generateECPolynomial(this.degree);
      };
      ReedSolomonEncoder.prototype.encode = function encode(data) {
        if (!this.genPoly) {
          throw new Error("Encoder not initialized");
        }
        const paddedData = new Uint8Array(data.length + this.degree);
        paddedData.set(data);
        const remainder = Polynomial.mod(paddedData, this.genPoly);
        const start2 = this.degree - remainder.length;
        if (start2 > 0) {
          const buff = new Uint8Array(this.degree);
          buff.set(remainder, start2);
          return buff;
        }
        return remainder;
      };
      module.exports = ReedSolomonEncoder;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/version-check.js
  var require_version_check = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/version-check.js"(exports) {
      exports.isValid = function isValid(version) {
        return !isNaN(version) && version >= 1 && version <= 40;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/regex.js
  var require_regex = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/regex.js"(exports) {
      var numeric = "[0-9]+";
      var alphanumeric = "[A-Z $%*+\\-./:]+";
      var kanji = "(?:[u3000-u303F]|[u3040-u309F]|[u30A0-u30FF]|[uFF00-uFFEF]|[u4E00-u9FAF]|[u2605-u2606]|[u2190-u2195]|u203B|[u2010u2015u2018u2019u2025u2026u201Cu201Du2225u2260]|[u0391-u0451]|[u00A7u00A8u00B1u00B4u00D7u00F7])+";
      kanji = kanji.replace(/u/g, "\\u");
      var byte = "(?:(?![A-Z0-9 $%*+\\-./:]|" + kanji + ")(?:.|[\r\n]))+";
      exports.KANJI = new RegExp(kanji, "g");
      exports.BYTE_KANJI = new RegExp("[^A-Z0-9 $%*+\\-./:]+", "g");
      exports.BYTE = new RegExp(byte, "g");
      exports.NUMERIC = new RegExp(numeric, "g");
      exports.ALPHANUMERIC = new RegExp(alphanumeric, "g");
      var TEST_KANJI = new RegExp("^" + kanji + "$");
      var TEST_NUMERIC = new RegExp("^" + numeric + "$");
      var TEST_ALPHANUMERIC = new RegExp("^[A-Z0-9 $%*+\\-./:]+$");
      exports.testKanji = function testKanji(str) {
        return TEST_KANJI.test(str);
      };
      exports.testNumeric = function testNumeric(str) {
        return TEST_NUMERIC.test(str);
      };
      exports.testAlphanumeric = function testAlphanumeric(str) {
        return TEST_ALPHANUMERIC.test(str);
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/mode.js
  var require_mode = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/mode.js"(exports) {
      var VersionCheck = require_version_check();
      var Regex = require_regex();
      exports.NUMERIC = {
        id: "Numeric",
        bit: 1 << 0,
        ccBits: [10, 12, 14]
      };
      exports.ALPHANUMERIC = {
        id: "Alphanumeric",
        bit: 1 << 1,
        ccBits: [9, 11, 13]
      };
      exports.BYTE = {
        id: "Byte",
        bit: 1 << 2,
        ccBits: [8, 16, 16]
      };
      exports.KANJI = {
        id: "Kanji",
        bit: 1 << 3,
        ccBits: [8, 10, 12]
      };
      exports.MIXED = {
        bit: -1
      };
      exports.getCharCountIndicator = function getCharCountIndicator(mode, version) {
        if (!mode.ccBits) throw new Error("Invalid mode: " + mode);
        if (!VersionCheck.isValid(version)) {
          throw new Error("Invalid version: " + version);
        }
        if (version >= 1 && version < 10) return mode.ccBits[0];
        else if (version < 27) return mode.ccBits[1];
        return mode.ccBits[2];
      };
      exports.getBestModeForData = function getBestModeForData(dataStr) {
        if (Regex.testNumeric(dataStr)) return exports.NUMERIC;
        else if (Regex.testAlphanumeric(dataStr)) return exports.ALPHANUMERIC;
        else if (Regex.testKanji(dataStr)) return exports.KANJI;
        else return exports.BYTE;
      };
      exports.toString = function toString(mode) {
        if (mode && mode.id) return mode.id;
        throw new Error("Invalid mode");
      };
      exports.isValid = function isValid(mode) {
        return mode && mode.bit && mode.ccBits;
      };
      function fromString(string) {
        if (typeof string !== "string") {
          throw new Error("Param is not a string");
        }
        const lcStr = string.toLowerCase();
        switch (lcStr) {
          case "numeric":
            return exports.NUMERIC;
          case "alphanumeric":
            return exports.ALPHANUMERIC;
          case "kanji":
            return exports.KANJI;
          case "byte":
            return exports.BYTE;
          default:
            throw new Error("Unknown mode: " + string);
        }
      }
      exports.from = function from(value, defaultValue) {
        if (exports.isValid(value)) {
          return value;
        }
        try {
          return fromString(value);
        } catch (e) {
          return defaultValue;
        }
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/version.js
  var require_version = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/version.js"(exports) {
      var Utils = require_utils();
      var ECCode = require_error_correction_code();
      var ECLevel = require_error_correction_level();
      var Mode = require_mode();
      var VersionCheck = require_version_check();
      var G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
      var G18_BCH = Utils.getBCHDigit(G18);
      function getBestVersionForDataLength(mode, length, errorCorrectionLevel) {
        for (let currentVersion = 1; currentVersion <= 40; currentVersion++) {
          if (length <= exports.getCapacity(currentVersion, errorCorrectionLevel, mode)) {
            return currentVersion;
          }
        }
        return void 0;
      }
      function getReservedBitsCount(mode, version) {
        return Mode.getCharCountIndicator(mode, version) + 4;
      }
      function getTotalBitsFromDataArray(segments, version) {
        let totalBits = 0;
        segments.forEach(function(data) {
          const reservedBits = getReservedBitsCount(data.mode, version);
          totalBits += reservedBits + data.getBitsLength();
        });
        return totalBits;
      }
      function getBestVersionForMixedData(segments, errorCorrectionLevel) {
        for (let currentVersion = 1; currentVersion <= 40; currentVersion++) {
          const length = getTotalBitsFromDataArray(segments, currentVersion);
          if (length <= exports.getCapacity(currentVersion, errorCorrectionLevel, Mode.MIXED)) {
            return currentVersion;
          }
        }
        return void 0;
      }
      exports.from = function from(value, defaultValue) {
        if (VersionCheck.isValid(value)) {
          return parseInt(value, 10);
        }
        return defaultValue;
      };
      exports.getCapacity = function getCapacity(version, errorCorrectionLevel, mode) {
        if (!VersionCheck.isValid(version)) {
          throw new Error("Invalid QR Code version");
        }
        if (typeof mode === "undefined") mode = Mode.BYTE;
        const totalCodewords = Utils.getSymbolTotalCodewords(version);
        const ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel);
        const dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
        if (mode === Mode.MIXED) return dataTotalCodewordsBits;
        const usableBits = dataTotalCodewordsBits - getReservedBitsCount(mode, version);
        switch (mode) {
          case Mode.NUMERIC:
            return Math.floor(usableBits / 10 * 3);
          case Mode.ALPHANUMERIC:
            return Math.floor(usableBits / 11 * 2);
          case Mode.KANJI:
            return Math.floor(usableBits / 13);
          case Mode.BYTE:
          default:
            return Math.floor(usableBits / 8);
        }
      };
      exports.getBestVersionForData = function getBestVersionForData(data, errorCorrectionLevel) {
        let seg;
        const ecl = ECLevel.from(errorCorrectionLevel, ECLevel.M);
        if (Array.isArray(data)) {
          if (data.length > 1) {
            return getBestVersionForMixedData(data, ecl);
          }
          if (data.length === 0) {
            return 1;
          }
          seg = data[0];
        } else {
          seg = data;
        }
        return getBestVersionForDataLength(seg.mode, seg.getLength(), ecl);
      };
      exports.getEncodedBits = function getEncodedBits(version) {
        if (!VersionCheck.isValid(version) || version < 7) {
          throw new Error("Invalid QR Code version");
        }
        let d = version << 12;
        while (Utils.getBCHDigit(d) - G18_BCH >= 0) {
          d ^= G18 << Utils.getBCHDigit(d) - G18_BCH;
        }
        return version << 12 | d;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/format-info.js
  var require_format_info = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/format-info.js"(exports) {
      var Utils = require_utils();
      var G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
      var G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
      var G15_BCH = Utils.getBCHDigit(G15);
      exports.getEncodedBits = function getEncodedBits(errorCorrectionLevel, mask) {
        const data = errorCorrectionLevel.bit << 3 | mask;
        let d = data << 10;
        while (Utils.getBCHDigit(d) - G15_BCH >= 0) {
          d ^= G15 << Utils.getBCHDigit(d) - G15_BCH;
        }
        return (data << 10 | d) ^ G15_MASK;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/numeric-data.js
  var require_numeric_data = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/numeric-data.js"(exports, module) {
      var Mode = require_mode();
      function NumericData(data) {
        this.mode = Mode.NUMERIC;
        this.data = data.toString();
      }
      NumericData.getBitsLength = function getBitsLength(length) {
        return 10 * Math.floor(length / 3) + (length % 3 ? length % 3 * 3 + 1 : 0);
      };
      NumericData.prototype.getLength = function getLength() {
        return this.data.length;
      };
      NumericData.prototype.getBitsLength = function getBitsLength() {
        return NumericData.getBitsLength(this.data.length);
      };
      NumericData.prototype.write = function write(bitBuffer) {
        let i, group, value;
        for (i = 0; i + 3 <= this.data.length; i += 3) {
          group = this.data.substr(i, 3);
          value = parseInt(group, 10);
          bitBuffer.put(value, 10);
        }
        const remainingNum = this.data.length - i;
        if (remainingNum > 0) {
          group = this.data.substr(i);
          value = parseInt(group, 10);
          bitBuffer.put(value, remainingNum * 3 + 1);
        }
      };
      module.exports = NumericData;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/alphanumeric-data.js
  var require_alphanumeric_data = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/alphanumeric-data.js"(exports, module) {
      var Mode = require_mode();
      var ALPHA_NUM_CHARS = [
        "0",
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "A",
        "B",
        "C",
        "D",
        "E",
        "F",
        "G",
        "H",
        "I",
        "J",
        "K",
        "L",
        "M",
        "N",
        "O",
        "P",
        "Q",
        "R",
        "S",
        "T",
        "U",
        "V",
        "W",
        "X",
        "Y",
        "Z",
        " ",
        "$",
        "%",
        "*",
        "+",
        "-",
        ".",
        "/",
        ":"
      ];
      function AlphanumericData(data) {
        this.mode = Mode.ALPHANUMERIC;
        this.data = data;
      }
      AlphanumericData.getBitsLength = function getBitsLength(length) {
        return 11 * Math.floor(length / 2) + 6 * (length % 2);
      };
      AlphanumericData.prototype.getLength = function getLength() {
        return this.data.length;
      };
      AlphanumericData.prototype.getBitsLength = function getBitsLength() {
        return AlphanumericData.getBitsLength(this.data.length);
      };
      AlphanumericData.prototype.write = function write(bitBuffer) {
        let i;
        for (i = 0; i + 2 <= this.data.length; i += 2) {
          let value = ALPHA_NUM_CHARS.indexOf(this.data[i]) * 45;
          value += ALPHA_NUM_CHARS.indexOf(this.data[i + 1]);
          bitBuffer.put(value, 11);
        }
        if (this.data.length % 2) {
          bitBuffer.put(ALPHA_NUM_CHARS.indexOf(this.data[i]), 6);
        }
      };
      module.exports = AlphanumericData;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/byte-data.js
  var require_byte_data = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/byte-data.js"(exports, module) {
      var Mode = require_mode();
      function ByteData(data) {
        this.mode = Mode.BYTE;
        if (typeof data === "string") {
          this.data = new TextEncoder().encode(data);
        } else {
          this.data = new Uint8Array(data);
        }
      }
      ByteData.getBitsLength = function getBitsLength(length) {
        return length * 8;
      };
      ByteData.prototype.getLength = function getLength() {
        return this.data.length;
      };
      ByteData.prototype.getBitsLength = function getBitsLength() {
        return ByteData.getBitsLength(this.data.length);
      };
      ByteData.prototype.write = function(bitBuffer) {
        for (let i = 0, l = this.data.length; i < l; i++) {
          bitBuffer.put(this.data[i], 8);
        }
      };
      module.exports = ByteData;
    }
  });

  // mock-app/node_modules/qrcode/lib/core/kanji-data.js
  var require_kanji_data = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/kanji-data.js"(exports, module) {
      var Mode = require_mode();
      var Utils = require_utils();
      function KanjiData(data) {
        this.mode = Mode.KANJI;
        this.data = data;
      }
      KanjiData.getBitsLength = function getBitsLength(length) {
        return length * 13;
      };
      KanjiData.prototype.getLength = function getLength() {
        return this.data.length;
      };
      KanjiData.prototype.getBitsLength = function getBitsLength() {
        return KanjiData.getBitsLength(this.data.length);
      };
      KanjiData.prototype.write = function(bitBuffer) {
        let i;
        for (i = 0; i < this.data.length; i++) {
          let value = Utils.toSJIS(this.data[i]);
          if (value >= 33088 && value <= 40956) {
            value -= 33088;
          } else if (value >= 57408 && value <= 60351) {
            value -= 49472;
          } else {
            throw new Error(
              "Invalid SJIS character: " + this.data[i] + "\nMake sure your charset is UTF-8"
            );
          }
          value = (value >>> 8 & 255) * 192 + (value & 255);
          bitBuffer.put(value, 13);
        }
      };
      module.exports = KanjiData;
    }
  });

  // mock-app/node_modules/dijkstrajs/dijkstra.js
  var require_dijkstra = __commonJS({
    "mock-app/node_modules/dijkstrajs/dijkstra.js"(exports, module) {
      "use strict";
      var dijkstra = {
        single_source_shortest_paths: function(graph, s, d) {
          var predecessors = {};
          var costs = {};
          costs[s] = 0;
          var open = dijkstra.PriorityQueue.make();
          open.push(s, 0);
          var closest, u, v, cost_of_s_to_u, adjacent_nodes, cost_of_e, cost_of_s_to_u_plus_cost_of_e, cost_of_s_to_v, first_visit;
          while (!open.empty()) {
            closest = open.pop();
            u = closest.value;
            cost_of_s_to_u = closest.cost;
            adjacent_nodes = graph[u] || {};
            for (v in adjacent_nodes) {
              if (adjacent_nodes.hasOwnProperty(v)) {
                cost_of_e = adjacent_nodes[v];
                cost_of_s_to_u_plus_cost_of_e = cost_of_s_to_u + cost_of_e;
                cost_of_s_to_v = costs[v];
                first_visit = typeof costs[v] === "undefined";
                if (first_visit || cost_of_s_to_v > cost_of_s_to_u_plus_cost_of_e) {
                  costs[v] = cost_of_s_to_u_plus_cost_of_e;
                  open.push(v, cost_of_s_to_u_plus_cost_of_e);
                  predecessors[v] = u;
                }
              }
            }
          }
          if (typeof d !== "undefined" && typeof costs[d] === "undefined") {
            var msg = ["Could not find a path from ", s, " to ", d, "."].join("");
            throw new Error(msg);
          }
          return predecessors;
        },
        extract_shortest_path_from_predecessor_list: function(predecessors, d) {
          var nodes = [];
          var u = d;
          var predecessor;
          while (u) {
            nodes.push(u);
            predecessor = predecessors[u];
            u = predecessors[u];
          }
          nodes.reverse();
          return nodes;
        },
        find_path: function(graph, s, d) {
          var predecessors = dijkstra.single_source_shortest_paths(graph, s, d);
          return dijkstra.extract_shortest_path_from_predecessor_list(
            predecessors,
            d
          );
        },
        /**
         * A very naive priority queue implementation.
         */
        PriorityQueue: {
          make: function(opts) {
            var T = dijkstra.PriorityQueue, t = {}, key;
            opts = opts || {};
            for (key in T) {
              if (T.hasOwnProperty(key)) {
                t[key] = T[key];
              }
            }
            t.queue = [];
            t.sorter = opts.sorter || T.default_sorter;
            return t;
          },
          default_sorter: function(a, b) {
            return a.cost - b.cost;
          },
          /**
           * Add a new item to the queue and ensure the highest priority element
           * is at the front of the queue.
           */
          push: function(value, cost) {
            var item = { value, cost };
            this.queue.push(item);
            this.queue.sort(this.sorter);
          },
          /**
           * Return the highest priority element in the queue.
           */
          pop: function() {
            return this.queue.shift();
          },
          empty: function() {
            return this.queue.length === 0;
          }
        }
      };
      if (typeof module !== "undefined") {
        module.exports = dijkstra;
      }
    }
  });

  // mock-app/node_modules/qrcode/lib/core/segments.js
  var require_segments = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/segments.js"(exports) {
      var Mode = require_mode();
      var NumericData = require_numeric_data();
      var AlphanumericData = require_alphanumeric_data();
      var ByteData = require_byte_data();
      var KanjiData = require_kanji_data();
      var Regex = require_regex();
      var Utils = require_utils();
      var dijkstra = require_dijkstra();
      function getStringByteLength(str) {
        return unescape(encodeURIComponent(str)).length;
      }
      function getSegments(regex, mode, str) {
        const segments = [];
        let result;
        while ((result = regex.exec(str)) !== null) {
          segments.push({
            data: result[0],
            index: result.index,
            mode,
            length: result[0].length
          });
        }
        return segments;
      }
      function getSegmentsFromString(dataStr) {
        const numSegs = getSegments(Regex.NUMERIC, Mode.NUMERIC, dataStr);
        const alphaNumSegs = getSegments(Regex.ALPHANUMERIC, Mode.ALPHANUMERIC, dataStr);
        let byteSegs;
        let kanjiSegs;
        if (Utils.isKanjiModeEnabled()) {
          byteSegs = getSegments(Regex.BYTE, Mode.BYTE, dataStr);
          kanjiSegs = getSegments(Regex.KANJI, Mode.KANJI, dataStr);
        } else {
          byteSegs = getSegments(Regex.BYTE_KANJI, Mode.BYTE, dataStr);
          kanjiSegs = [];
        }
        const segs = numSegs.concat(alphaNumSegs, byteSegs, kanjiSegs);
        return segs.sort(function(s1, s2) {
          return s1.index - s2.index;
        }).map(function(obj) {
          return {
            data: obj.data,
            mode: obj.mode,
            length: obj.length
          };
        });
      }
      function getSegmentBitsLength(length, mode) {
        switch (mode) {
          case Mode.NUMERIC:
            return NumericData.getBitsLength(length);
          case Mode.ALPHANUMERIC:
            return AlphanumericData.getBitsLength(length);
          case Mode.KANJI:
            return KanjiData.getBitsLength(length);
          case Mode.BYTE:
            return ByteData.getBitsLength(length);
        }
      }
      function mergeSegments(segs) {
        return segs.reduce(function(acc, curr) {
          const prevSeg = acc.length - 1 >= 0 ? acc[acc.length - 1] : null;
          if (prevSeg && prevSeg.mode === curr.mode) {
            acc[acc.length - 1].data += curr.data;
            return acc;
          }
          acc.push(curr);
          return acc;
        }, []);
      }
      function buildNodes(segs) {
        const nodes = [];
        for (let i = 0; i < segs.length; i++) {
          const seg = segs[i];
          switch (seg.mode) {
            case Mode.NUMERIC:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.ALPHANUMERIC, length: seg.length },
                { data: seg.data, mode: Mode.BYTE, length: seg.length }
              ]);
              break;
            case Mode.ALPHANUMERIC:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.BYTE, length: seg.length }
              ]);
              break;
            case Mode.KANJI:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
              ]);
              break;
            case Mode.BYTE:
              nodes.push([
                { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
              ]);
          }
        }
        return nodes;
      }
      function buildGraph(nodes, version) {
        const table = {};
        const graph = { start: {} };
        let prevNodeIds = ["start"];
        for (let i = 0; i < nodes.length; i++) {
          const nodeGroup = nodes[i];
          const currentNodeIds = [];
          for (let j = 0; j < nodeGroup.length; j++) {
            const node = nodeGroup[j];
            const key = "" + i + j;
            currentNodeIds.push(key);
            table[key] = { node, lastCount: 0 };
            graph[key] = {};
            for (let n = 0; n < prevNodeIds.length; n++) {
              const prevNodeId = prevNodeIds[n];
              if (table[prevNodeId] && table[prevNodeId].node.mode === node.mode) {
                graph[prevNodeId][key] = getSegmentBitsLength(table[prevNodeId].lastCount + node.length, node.mode) - getSegmentBitsLength(table[prevNodeId].lastCount, node.mode);
                table[prevNodeId].lastCount += node.length;
              } else {
                if (table[prevNodeId]) table[prevNodeId].lastCount = node.length;
                graph[prevNodeId][key] = getSegmentBitsLength(node.length, node.mode) + 4 + Mode.getCharCountIndicator(node.mode, version);
              }
            }
          }
          prevNodeIds = currentNodeIds;
        }
        for (let n = 0; n < prevNodeIds.length; n++) {
          graph[prevNodeIds[n]].end = 0;
        }
        return { map: graph, table };
      }
      function buildSingleSegment(data, modesHint) {
        let mode;
        const bestMode = Mode.getBestModeForData(data);
        mode = Mode.from(modesHint, bestMode);
        if (mode !== Mode.BYTE && mode.bit < bestMode.bit) {
          throw new Error('"' + data + '" cannot be encoded with mode ' + Mode.toString(mode) + ".\n Suggested mode is: " + Mode.toString(bestMode));
        }
        if (mode === Mode.KANJI && !Utils.isKanjiModeEnabled()) {
          mode = Mode.BYTE;
        }
        switch (mode) {
          case Mode.NUMERIC:
            return new NumericData(data);
          case Mode.ALPHANUMERIC:
            return new AlphanumericData(data);
          case Mode.KANJI:
            return new KanjiData(data);
          case Mode.BYTE:
            return new ByteData(data);
        }
      }
      exports.fromArray = function fromArray(array) {
        return array.reduce(function(acc, seg) {
          if (typeof seg === "string") {
            acc.push(buildSingleSegment(seg, null));
          } else if (seg.data) {
            acc.push(buildSingleSegment(seg.data, seg.mode));
          }
          return acc;
        }, []);
      };
      exports.fromString = function fromString(data, version) {
        const segs = getSegmentsFromString(data, Utils.isKanjiModeEnabled());
        const nodes = buildNodes(segs);
        const graph = buildGraph(nodes, version);
        const path = dijkstra.find_path(graph.map, "start", "end");
        const optimizedSegs = [];
        for (let i = 1; i < path.length - 1; i++) {
          optimizedSegs.push(graph.table[path[i]].node);
        }
        return exports.fromArray(mergeSegments(optimizedSegs));
      };
      exports.rawSplit = function rawSplit(data) {
        return exports.fromArray(
          getSegmentsFromString(data, Utils.isKanjiModeEnabled())
        );
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/core/qrcode.js
  var require_qrcode = __commonJS({
    "mock-app/node_modules/qrcode/lib/core/qrcode.js"(exports) {
      var Utils = require_utils();
      var ECLevel = require_error_correction_level();
      var BitBuffer = require_bit_buffer();
      var BitMatrix = require_bit_matrix();
      var AlignmentPattern = require_alignment_pattern();
      var FinderPattern = require_finder_pattern();
      var MaskPattern = require_mask_pattern();
      var ECCode = require_error_correction_code();
      var ReedSolomonEncoder = require_reed_solomon_encoder();
      var Version = require_version();
      var FormatInfo = require_format_info();
      var Mode = require_mode();
      var Segments = require_segments();
      function setupFinderPattern(matrix, version) {
        const size = matrix.size;
        const pos = FinderPattern.getPositions(version);
        for (let i = 0; i < pos.length; i++) {
          const row = pos[i][0];
          const col = pos[i][1];
          for (let r = -1; r <= 7; r++) {
            if (row + r <= -1 || size <= row + r) continue;
            for (let c = -1; c <= 7; c++) {
              if (col + c <= -1 || size <= col + c) continue;
              if (r >= 0 && r <= 6 && (c === 0 || c === 6) || c >= 0 && c <= 6 && (r === 0 || r === 6) || r >= 2 && r <= 4 && c >= 2 && c <= 4) {
                matrix.set(row + r, col + c, true, true);
              } else {
                matrix.set(row + r, col + c, false, true);
              }
            }
          }
        }
      }
      function setupTimingPattern(matrix) {
        const size = matrix.size;
        for (let r = 8; r < size - 8; r++) {
          const value = r % 2 === 0;
          matrix.set(r, 6, value, true);
          matrix.set(6, r, value, true);
        }
      }
      function setupAlignmentPattern(matrix, version) {
        const pos = AlignmentPattern.getPositions(version);
        for (let i = 0; i < pos.length; i++) {
          const row = pos[i][0];
          const col = pos[i][1];
          for (let r = -2; r <= 2; r++) {
            for (let c = -2; c <= 2; c++) {
              if (r === -2 || r === 2 || c === -2 || c === 2 || r === 0 && c === 0) {
                matrix.set(row + r, col + c, true, true);
              } else {
                matrix.set(row + r, col + c, false, true);
              }
            }
          }
        }
      }
      function setupVersionInfo(matrix, version) {
        const size = matrix.size;
        const bits = Version.getEncodedBits(version);
        let row, col, mod2;
        for (let i = 0; i < 18; i++) {
          row = Math.floor(i / 3);
          col = i % 3 + size - 8 - 3;
          mod2 = (bits >> i & 1) === 1;
          matrix.set(row, col, mod2, true);
          matrix.set(col, row, mod2, true);
        }
      }
      function setupFormatInfo(matrix, errorCorrectionLevel, maskPattern) {
        const size = matrix.size;
        const bits = FormatInfo.getEncodedBits(errorCorrectionLevel, maskPattern);
        let i, mod2;
        for (i = 0; i < 15; i++) {
          mod2 = (bits >> i & 1) === 1;
          if (i < 6) {
            matrix.set(i, 8, mod2, true);
          } else if (i < 8) {
            matrix.set(i + 1, 8, mod2, true);
          } else {
            matrix.set(size - 15 + i, 8, mod2, true);
          }
          if (i < 8) {
            matrix.set(8, size - i - 1, mod2, true);
          } else if (i < 9) {
            matrix.set(8, 15 - i - 1 + 1, mod2, true);
          } else {
            matrix.set(8, 15 - i - 1, mod2, true);
          }
        }
        matrix.set(size - 8, 8, 1, true);
      }
      function setupData(matrix, data) {
        const size = matrix.size;
        let inc = -1;
        let row = size - 1;
        let bitIndex = 7;
        let byteIndex = 0;
        for (let col = size - 1; col > 0; col -= 2) {
          if (col === 6) col--;
          while (true) {
            for (let c = 0; c < 2; c++) {
              if (!matrix.isReserved(row, col - c)) {
                let dark = false;
                if (byteIndex < data.length) {
                  dark = (data[byteIndex] >>> bitIndex & 1) === 1;
                }
                matrix.set(row, col - c, dark);
                bitIndex--;
                if (bitIndex === -1) {
                  byteIndex++;
                  bitIndex = 7;
                }
              }
            }
            row += inc;
            if (row < 0 || size <= row) {
              row -= inc;
              inc = -inc;
              break;
            }
          }
        }
      }
      function createData(version, errorCorrectionLevel, segments) {
        const buffer = new BitBuffer();
        segments.forEach(function(data) {
          buffer.put(data.mode.bit, 4);
          buffer.put(data.getLength(), Mode.getCharCountIndicator(data.mode, version));
          data.write(buffer);
        });
        const totalCodewords = Utils.getSymbolTotalCodewords(version);
        const ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel);
        const dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
        if (buffer.getLengthInBits() + 4 <= dataTotalCodewordsBits) {
          buffer.put(0, 4);
        }
        while (buffer.getLengthInBits() % 8 !== 0) {
          buffer.putBit(0);
        }
        const remainingByte = (dataTotalCodewordsBits - buffer.getLengthInBits()) / 8;
        for (let i = 0; i < remainingByte; i++) {
          buffer.put(i % 2 ? 17 : 236, 8);
        }
        return createCodewords(buffer, version, errorCorrectionLevel);
      }
      function createCodewords(bitBuffer, version, errorCorrectionLevel) {
        const totalCodewords = Utils.getSymbolTotalCodewords(version);
        const ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel);
        const dataTotalCodewords = totalCodewords - ecTotalCodewords;
        const ecTotalBlocks = ECCode.getBlocksCount(version, errorCorrectionLevel);
        const blocksInGroup2 = totalCodewords % ecTotalBlocks;
        const blocksInGroup1 = ecTotalBlocks - blocksInGroup2;
        const totalCodewordsInGroup1 = Math.floor(totalCodewords / ecTotalBlocks);
        const dataCodewordsInGroup1 = Math.floor(dataTotalCodewords / ecTotalBlocks);
        const dataCodewordsInGroup2 = dataCodewordsInGroup1 + 1;
        const ecCount = totalCodewordsInGroup1 - dataCodewordsInGroup1;
        const rs = new ReedSolomonEncoder(ecCount);
        let offset = 0;
        const dcData = new Array(ecTotalBlocks);
        const ecData = new Array(ecTotalBlocks);
        let maxDataSize = 0;
        const buffer = new Uint8Array(bitBuffer.buffer);
        for (let b = 0; b < ecTotalBlocks; b++) {
          const dataSize = b < blocksInGroup1 ? dataCodewordsInGroup1 : dataCodewordsInGroup2;
          dcData[b] = buffer.slice(offset, offset + dataSize);
          ecData[b] = rs.encode(dcData[b]);
          offset += dataSize;
          maxDataSize = Math.max(maxDataSize, dataSize);
        }
        const data = new Uint8Array(totalCodewords);
        let index = 0;
        let i, r;
        for (i = 0; i < maxDataSize; i++) {
          for (r = 0; r < ecTotalBlocks; r++) {
            if (i < dcData[r].length) {
              data[index++] = dcData[r][i];
            }
          }
        }
        for (i = 0; i < ecCount; i++) {
          for (r = 0; r < ecTotalBlocks; r++) {
            data[index++] = ecData[r][i];
          }
        }
        return data;
      }
      function createSymbol(data, version, errorCorrectionLevel, maskPattern) {
        let segments;
        if (Array.isArray(data)) {
          segments = Segments.fromArray(data);
        } else if (typeof data === "string") {
          let estimatedVersion = version;
          if (!estimatedVersion) {
            const rawSegments = Segments.rawSplit(data);
            estimatedVersion = Version.getBestVersionForData(rawSegments, errorCorrectionLevel);
          }
          segments = Segments.fromString(data, estimatedVersion || 40);
        } else {
          throw new Error("Invalid data");
        }
        const bestVersion = Version.getBestVersionForData(segments, errorCorrectionLevel);
        if (!bestVersion) {
          throw new Error("The amount of data is too big to be stored in a QR Code");
        }
        if (!version) {
          version = bestVersion;
        } else if (version < bestVersion) {
          throw new Error(
            "\nThe chosen QR Code version cannot contain this amount of data.\nMinimum version required to store current data is: " + bestVersion + ".\n"
          );
        }
        const dataBits = createData(version, errorCorrectionLevel, segments);
        const moduleCount = Utils.getSymbolSize(version);
        const modules = new BitMatrix(moduleCount);
        setupFinderPattern(modules, version);
        setupTimingPattern(modules);
        setupAlignmentPattern(modules, version);
        setupFormatInfo(modules, errorCorrectionLevel, 0);
        if (version >= 7) {
          setupVersionInfo(modules, version);
        }
        setupData(modules, dataBits);
        if (isNaN(maskPattern)) {
          maskPattern = MaskPattern.getBestMask(
            modules,
            setupFormatInfo.bind(null, modules, errorCorrectionLevel)
          );
        }
        MaskPattern.applyMask(maskPattern, modules);
        setupFormatInfo(modules, errorCorrectionLevel, maskPattern);
        return {
          modules,
          version,
          errorCorrectionLevel,
          maskPattern,
          segments
        };
      }
      exports.create = function create(data, options) {
        if (typeof data === "undefined" || data === "") {
          throw new Error("No input text");
        }
        let errorCorrectionLevel = ECLevel.M;
        let version;
        let mask;
        if (typeof options !== "undefined") {
          errorCorrectionLevel = ECLevel.from(options.errorCorrectionLevel, ECLevel.M);
          version = Version.from(options.version);
          mask = MaskPattern.from(options.maskPattern);
          if (options.toSJISFunc) {
            Utils.setToSJISFunction(options.toSJISFunc);
          }
        }
        return createSymbol(data, version, errorCorrectionLevel, mask);
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/renderer/utils.js
  var require_utils2 = __commonJS({
    "mock-app/node_modules/qrcode/lib/renderer/utils.js"(exports) {
      function hex2rgba(hex2) {
        if (typeof hex2 === "number") {
          hex2 = hex2.toString();
        }
        if (typeof hex2 !== "string") {
          throw new Error("Color should be defined as hex string");
        }
        let hexCode = hex2.slice().replace("#", "").split("");
        if (hexCode.length < 3 || hexCode.length === 5 || hexCode.length > 8) {
          throw new Error("Invalid hex color: " + hex2);
        }
        if (hexCode.length === 3 || hexCode.length === 4) {
          hexCode = Array.prototype.concat.apply([], hexCode.map(function(c) {
            return [c, c];
          }));
        }
        if (hexCode.length === 6) hexCode.push("F", "F");
        const hexValue = parseInt(hexCode.join(""), 16);
        return {
          r: hexValue >> 24 & 255,
          g: hexValue >> 16 & 255,
          b: hexValue >> 8 & 255,
          a: hexValue & 255,
          hex: "#" + hexCode.slice(0, 6).join("")
        };
      }
      exports.getOptions = function getOptions(options) {
        if (!options) options = {};
        if (!options.color) options.color = {};
        const margin = typeof options.margin === "undefined" || options.margin === null || options.margin < 0 ? 4 : options.margin;
        const width = options.width && options.width >= 21 ? options.width : void 0;
        const scale = options.scale || 4;
        return {
          width,
          scale: width ? 4 : scale,
          margin,
          color: {
            dark: hex2rgba(options.color.dark || "#000000ff"),
            light: hex2rgba(options.color.light || "#ffffffff")
          },
          type: options.type,
          rendererOpts: options.rendererOpts || {}
        };
      };
      exports.getScale = function getScale(qrSize, opts) {
        return opts.width && opts.width >= qrSize + opts.margin * 2 ? opts.width / (qrSize + opts.margin * 2) : opts.scale;
      };
      exports.getImageWidth = function getImageWidth(qrSize, opts) {
        const scale = exports.getScale(qrSize, opts);
        return Math.floor((qrSize + opts.margin * 2) * scale);
      };
      exports.qrToImageData = function qrToImageData(imgData, qr, opts) {
        const size = qr.modules.size;
        const data = qr.modules.data;
        const scale = exports.getScale(size, opts);
        const symbolSize = Math.floor((size + opts.margin * 2) * scale);
        const scaledMargin = opts.margin * scale;
        const palette = [opts.color.light, opts.color.dark];
        for (let i = 0; i < symbolSize; i++) {
          for (let j = 0; j < symbolSize; j++) {
            let posDst = (i * symbolSize + j) * 4;
            let pxColor = opts.color.light;
            if (i >= scaledMargin && j >= scaledMargin && i < symbolSize - scaledMargin && j < symbolSize - scaledMargin) {
              const iSrc = Math.floor((i - scaledMargin) / scale);
              const jSrc = Math.floor((j - scaledMargin) / scale);
              pxColor = palette[data[iSrc * size + jSrc] ? 1 : 0];
            }
            imgData[posDst++] = pxColor.r;
            imgData[posDst++] = pxColor.g;
            imgData[posDst++] = pxColor.b;
            imgData[posDst] = pxColor.a;
          }
        }
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/renderer/canvas.js
  var require_canvas = __commonJS({
    "mock-app/node_modules/qrcode/lib/renderer/canvas.js"(exports) {
      var Utils = require_utils2();
      function clearCanvas(ctx, canvas, size) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!canvas.style) canvas.style = {};
        canvas.height = size;
        canvas.width = size;
        canvas.style.height = size + "px";
        canvas.style.width = size + "px";
      }
      function getCanvasElement() {
        try {
          return document.createElement("canvas");
        } catch (e) {
          throw new Error("You need to specify a canvas element");
        }
      }
      exports.render = function render(qrData, canvas, options) {
        let opts = options;
        let canvasEl = canvas;
        if (typeof opts === "undefined" && (!canvas || !canvas.getContext)) {
          opts = canvas;
          canvas = void 0;
        }
        if (!canvas) {
          canvasEl = getCanvasElement();
        }
        opts = Utils.getOptions(opts);
        const size = Utils.getImageWidth(qrData.modules.size, opts);
        const ctx = canvasEl.getContext("2d");
        const image = ctx.createImageData(size, size);
        Utils.qrToImageData(image.data, qrData, opts);
        clearCanvas(ctx, canvasEl, size);
        ctx.putImageData(image, 0, 0);
        return canvasEl;
      };
      exports.renderToDataURL = function renderToDataURL(qrData, canvas, options) {
        let opts = options;
        if (typeof opts === "undefined" && (!canvas || !canvas.getContext)) {
          opts = canvas;
          canvas = void 0;
        }
        if (!opts) opts = {};
        const canvasEl = exports.render(qrData, canvas, opts);
        const type = opts.type || "image/png";
        const rendererOpts = opts.rendererOpts || {};
        return canvasEl.toDataURL(type, rendererOpts.quality);
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/renderer/svg-tag.js
  var require_svg_tag = __commonJS({
    "mock-app/node_modules/qrcode/lib/renderer/svg-tag.js"(exports) {
      var Utils = require_utils2();
      function getColorAttrib(color, attrib) {
        const alpha = color.a / 255;
        const str = attrib + '="' + color.hex + '"';
        return alpha < 1 ? str + " " + attrib + '-opacity="' + alpha.toFixed(2).slice(1) + '"' : str;
      }
      function svgCmd(cmd, x, y) {
        let str = cmd + x;
        if (typeof y !== "undefined") str += " " + y;
        return str;
      }
      function qrToPath(data, size, margin) {
        let path = "";
        let moveBy = 0;
        let newRow = false;
        let lineLength = 0;
        for (let i = 0; i < data.length; i++) {
          const col = Math.floor(i % size);
          const row = Math.floor(i / size);
          if (!col && !newRow) newRow = true;
          if (data[i]) {
            lineLength++;
            if (!(i > 0 && col > 0 && data[i - 1])) {
              path += newRow ? svgCmd("M", col + margin, 0.5 + row + margin) : svgCmd("m", moveBy, 0);
              moveBy = 0;
              newRow = false;
            }
            if (!(col + 1 < size && data[i + 1])) {
              path += svgCmd("h", lineLength);
              lineLength = 0;
            }
          } else {
            moveBy++;
          }
        }
        return path;
      }
      exports.render = function render(qrData, options, cb) {
        const opts = Utils.getOptions(options);
        const size = qrData.modules.size;
        const data = qrData.modules.data;
        const qrcodesize = size + opts.margin * 2;
        const bg = !opts.color.light.a ? "" : "<path " + getColorAttrib(opts.color.light, "fill") + ' d="M0 0h' + qrcodesize + "v" + qrcodesize + 'H0z"/>';
        const path = "<path " + getColorAttrib(opts.color.dark, "stroke") + ' d="' + qrToPath(data, size, opts.margin) + '"/>';
        const viewBox = 'viewBox="0 0 ' + qrcodesize + " " + qrcodesize + '"';
        const width = !opts.width ? "" : 'width="' + opts.width + '" height="' + opts.width + '" ';
        const svgTag = '<svg xmlns="http://www.w3.org/2000/svg" ' + width + viewBox + ' shape-rendering="crispEdges">' + bg + path + "</svg>\n";
        if (typeof cb === "function") {
          cb(null, svgTag);
        }
        return svgTag;
      };
    }
  });

  // mock-app/node_modules/qrcode/lib/browser.js
  var require_browser = __commonJS({
    "mock-app/node_modules/qrcode/lib/browser.js"(exports) {
      var canPromise = require_can_promise();
      var QRCode2 = require_qrcode();
      var CanvasRenderer = require_canvas();
      var SvgRenderer = require_svg_tag();
      function renderCanvas(renderFunc, canvas, text, opts, cb) {
        const args = [].slice.call(arguments, 1);
        const argsNum = args.length;
        const isLastArgCb = typeof args[argsNum - 1] === "function";
        if (!isLastArgCb && !canPromise()) {
          throw new Error("Callback required as last argument");
        }
        if (isLastArgCb) {
          if (argsNum < 2) {
            throw new Error("Too few arguments provided");
          }
          if (argsNum === 2) {
            cb = text;
            text = canvas;
            canvas = opts = void 0;
          } else if (argsNum === 3) {
            if (canvas.getContext && typeof cb === "undefined") {
              cb = opts;
              opts = void 0;
            } else {
              cb = opts;
              opts = text;
              text = canvas;
              canvas = void 0;
            }
          }
        } else {
          if (argsNum < 1) {
            throw new Error("Too few arguments provided");
          }
          if (argsNum === 1) {
            text = canvas;
            canvas = opts = void 0;
          } else if (argsNum === 2 && !canvas.getContext) {
            opts = text;
            text = canvas;
            canvas = void 0;
          }
          return new Promise(function(resolve, reject) {
            try {
              const data = QRCode2.create(text, opts);
              resolve(renderFunc(data, canvas, opts));
            } catch (e) {
              reject(e);
            }
          });
        }
        try {
          const data = QRCode2.create(text, opts);
          cb(null, renderFunc(data, canvas, opts));
        } catch (e) {
          cb(e);
        }
      }
      exports.create = QRCode2.create;
      exports.toCanvas = renderCanvas.bind(null, CanvasRenderer.render);
      exports.toDataURL = renderCanvas.bind(null, CanvasRenderer.renderToDataURL);
      exports.toString = renderCanvas.bind(null, function(data, _, opts) {
        return SvgRenderer.render(data, opts);
      });
    }
  });

  // core/node_modules/@noble/hashes/_u64.js
  var fromNumH = (n) => n / 2 ** 32 | 0;
  var fromNumL = (n) => n >>> 0;
  function setU64FromNum(view, byteOffset, n, isLE3) {
    const h = fromNumH(n);
    const l = fromNumL(n);
    view.setUint32(byteOffset, isLE3 ? l : h, isLE3);
    view.setUint32(byteOffset + 4, isLE3 ? h : l, isLE3);
  }

  // core/node_modules/@noble/hashes/utils.js
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  var hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function _checkOutputLength(length, title = "outputLen") {
    anumber(length, title);
    if (length >= 2 ** 29)
      throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
    return length;
  }
  function abool(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abytes(value, length, title = "") {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber(length, "length");
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function ahash(h) {
    if (typeof h !== "function" || typeof h.create !== "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
      throw new TypeError("expected a byte-stream hash");
    anumber(h.outputLen);
    anumber(h.blockLen);
    if (h.outputLen < 1 || h.blockLen < 1)
      throw new Error("hash blockLen / outputLen must be >= 1");
  }
  var aobject = (value, label) => {
    if (value === null || typeof value !== "object" || Array.isArray(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(atitle(label === "object" ? "" : label) + "expected object, got type=" + typeof value);
  };
  var aopts = (value, label) => {
    aobject(value, label);
    if (ArrayBuffer.isView(value))
      throw new TypeError(`"${label}" expected object, got ArrayBuffer view`);
    if (hasOwn(value, "__proto__"))
      throw new TypeError(`"${label}.__proto__" is not allowed`);
  };
  function aexists(instance, checkFinished = true) {
    if (checkFinished !== true && checkFinished !== false)
      throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function _i32(arr) {
    return new Int32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  }
  function clean(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function byteSwap32(arr) {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = byteSwap(arr[i]);
    }
    return arr;
  }
  var swap32IfBE = isLE ? (u) => u : byteSwap32;
  var hasHexBuiltin = /* @__PURE__ */ (() => (
    // @ts-ignore
    typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
  ))();
  var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
  function bytesToHex(bytes) {
    abytes(bytes);
    if (hasHexBuiltin)
      return bytes.toHex();
    const batch = [];
    let hex2 = "";
    for (const byte of bytes) {
      batch.push(hexes[byte]);
      if (batch.length === 4096) {
        hex2 += batch.join("");
        batch.length = 0;
      }
    }
    return hex2 + batch.join("");
  }
  function asciiToBase16(ch) {
    return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - (65 - 10) : ch >= 97 && ch <= 102 ? ch - (97 - 10) : void 0;
  }
  function hexToBytes(hex2) {
    if (typeof hex2 !== "string")
      throw new TypeError("hex string expected, got " + typeof hex2);
    if (hasHexBuiltin) {
      try {
        return Uint8Array.fromHex(hex2);
      } catch (error) {
        if (error instanceof SyntaxError)
          throw new RangeError(error.message);
        throw error;
      }
    }
    const hl = hex2.length;
    const al = hl / 2;
    if (hl % 2)
      throw new RangeError("hex string expected, got unpadded hex of length " + hl);
    const array = new Uint8Array(al);
    for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
      const n1 = asciiToBase16(hex2.charCodeAt(hi));
      const n2 = asciiToBase16(hex2.charCodeAt(hi + 1));
      if (n1 === void 0 || n2 === void 0) {
        const char = hex2[hi] + hex2[hi + 1];
        throw new RangeError('hex string expected, got non-hex character "' + char + '" at index ' + hi);
      }
      array[ai] = n1 * 16 + n2;
    }
    return array;
  }
  function concatBytes(...arrays) {
    let sum = 0;
    for (let i = 0; i < arrays.length; i++) {
      const a = arrays[i];
      abytes(a);
      sum += a.length;
    }
    const res = new Uint8Array(sum);
    for (let i = 0, pad = 0; i < arrays.length; i++) {
      const a = arrays[i];
      res.set(a, pad);
      pad += a.length;
    }
    return res;
  }
  function checkOpts(defaults, opts, title = "opts", keys = []) {
    aopts(defaults, "defaults");
    if (opts !== void 0)
      aopts(opts, title);
    const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
    if (opts === void 0)
      return merged;
    const proto = Object.getPrototypeOf(opts);
    if ((proto === Object.prototype || proto === null) && Object.getOwnPropertyNames(opts).length === Object.keys(opts).length)
      return merged;
    for (const k of keys.concat(Object.keys(defaults))) {
      if (hasOwn(opts, k)) {
        if (!Object.prototype.propertyIsEnumerable.call(opts, k))
          merged[k] = opts[k];
      } else if (k in opts) {
        for (let p = proto; p !== null; p = Object.getPrototypeOf(p)) {
          if (!hasOwn(p, k))
            continue;
          if (p === Object.prototype)
            break;
          throw new TypeError(`"${k}" option must be an own property`);
        }
      }
    }
    return merged;
  }
  function _hashOnce(hash, message) {
    try {
      _checkOutputLength(hash.outputLen);
      return hash.update(message).digest();
    } catch (error) {
      hash.destroy();
      throw error;
    }
  }
  function _digestOutput(hash) {
    let out;
    try {
      out = new Uint8Array(_checkOutputLength(hash.outputLen));
      hash.digestInto(out);
      return out;
    } catch (error) {
      if (out)
        clean(out);
      hash.destroy();
      throw error;
    }
  }
  function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
    const U8_PROTOTYPE = Uint8Array.prototype;
    const GET_PROTOTYPE = Object.getPrototypeOf;
    const IS_VIEW = ArrayBuffer.isView;
    const HAS_OWN = Object.prototype.hasOwnProperty;
    const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
    const oneShot = (msg, opts) => (
      // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
      // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
      // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
      onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
    );
    return Object.freeze(Object.assign(oneShot, stateful));
  }
  function _initHasher(hashC, hashCons, info) {
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    if (info)
      Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  function _createHasher(hashCons, info) {
    const hashC = (msg, opts) => {
      const h = hashCons(opts);
      try {
        return h.update(msg).digest();
      } catch (error) {
        h.destroy();
        throw error;
      }
    };
    return _initHasher(hashC, hashCons, info);
  }
  function _createXOFHasher(hashCons, info) {
    const hashC = (msg, opts) => _hashOnce(hashCons(opts), msg);
    return _initHasher(hashC, hashCons, info);
  }
  function randomBytes(bytesLength = 32) {
    anumber(bytesLength, "bytesLength");
    const cr = typeof globalThis === "object" ? globalThis.crypto : null;
    if (typeof cr?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined");
    if (bytesLength > 65536)
      throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
    return cr.getRandomValues(new Uint8Array(bytesLength));
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // core/node_modules/@noble/hashes/_md.js
  var HashMD = class {
    blockLen;
    outputLen;
    canXOF = false;
    padOffset;
    isLE;
    // For partial updates less than block size
    buffer;
    view;
    finished = false;
    length = 0;
    pos = 0;
    destroyed = false;
    constructor(blockLen, outputLen, padOffset, isLE3) {
      anumber(blockLen, "blockLen");
      anumber(outputLen, "outputLen");
      anumber(padOffset, "padOffset");
      abool(isLE3, "isLE");
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE3;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      let processed = false;
      for (let pos = 0; pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
            buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
            this.process(view, 0);
            buffer.fill(0);
            pos += blockLen;
            processed = true;
            continue;
          }
          const dataView = createView(data);
          for (; blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          processed = true;
          continue;
        }
        buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
          processed = true;
        }
      }
      this.length += data.length;
      if (processed)
        this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE: isLE3 } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      buffer.fill(0, pos);
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        buffer.fill(0);
      }
      setU64FromNum(view, blockLen - 8, this.length * 8, isLE3);
      this.process(view, 0);
      this.roundClean();
      const len = this.outputLen;
      const outLen = len / 4;
      const state = this.get();
      if (len % 4 || outLen > state.length)
        throw new Error("invalid outputLen");
      for (let i = 0, p = 0; i < outLen; i++, p += 4) {
        const w = state[i];
        if (isLE3) {
          out[p] = w;
          out[p + 1] = w >>> 8;
          out[p + 2] = w >>> 16;
          out[p + 3] = w >>> 24;
        } else {
          out[p] = w >>> 24;
          out[p + 1] = w >>> 16;
          out[p + 2] = w >>> 8;
          out[p + 3] = w;
        }
      }
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneIntoMeta(to) {
      const { buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (pos)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  };
  function _primeRoots(out, fn, check) {
    let h = 0;
    for (let p = 2, i = 0; i < out.length; p++) {
      let d = 2;
      while (p % d)
        d++;
      if (d === p) {
        const w = fn(p) % 1 * 2 ** 32 | 0;
        out[i++] = w;
        h = (h << 5) - h + w | 0;
      }
    }
    if (h !== check)
      throw new Error("invalid SHA2 constants");
    return out;
  }
  var SHA256_IV = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Uint32Array(8),
    Math.sqrt,
    -1516613119
  );
  var SHA512_IV = /* @__PURE__ */ Uint32Array.from([
    1779033703,
    4089235720,
    3144134277,
    2227873595,
    1013904242,
    4271175723,
    2773480762,
    1595750129,
    1359893119,
    2917565137,
    2600822924,
    725511199,
    528734635,
    4215389547,
    1541459225,
    327033209
  ]);

  // core/node_modules/@noble/hashes/sha2.js
  var SHA256_K = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Int32Array(64),
    Math.cbrt,
    -366505483
  );
  var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
  var sha256OneShotBusy = false;
  function setBig32(out, pos, word) {
    out[pos] = word >>> 24;
    out[pos + 1] = word >>> 16;
    out[pos + 2] = word >>> 8;
    out[pos + 3] = word;
  }
  var SHA256_S = /* @__PURE__ */ new Int32Array(8);
  function sha256Compress(S, W) {
    let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F2 = S[5], G = S[6], H = S[7];
    let T1 = 0, T2 = 0;
    for (let i = 0; i < 64; i += 2) {
      const j = i & 15;
      let w0 = W[j];
      if (i >= 16) {
        const W15 = W[j + 1 & 15], W22 = W[j + 14 & 15];
        w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
        W[j] = w0;
      }
      T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G ^ E & (F2 ^ G)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G;
      G = F2;
      F2 = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
      const j1 = i + 1 & 15;
      let w1 = W[j1];
      if (i >= 16) {
        const W15 = W[j1 + 1 & 15], W22 = W[j1 + 14 & 15];
        w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
        W[j1] = w1;
      }
      T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G ^ E & (F2 ^ G)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G;
      G = F2;
      F2 = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
    }
    S[0] = A + S[0] | 0;
    S[1] = B + S[1] | 0;
    S[2] = C + S[2] | 0;
    S[3] = D + S[3] | 0;
    S[4] = E + S[4] | 0;
    S[5] = F2 + S[5] | 0;
    S[6] = G + S[6] | 0;
    S[7] = H + S[7] | 0;
  }
  function sha256OneShotCore(input, len, IV, outputLen, W, S) {
    S.set(IV);
    for (let start2 = 0; ; start2 += 64) {
      const blockLen = Math.min(64, Math.max(0, len - start2));
      let pos = 0;
      for (; pos + 4 <= blockLen; pos += 4) {
        const offset = start2 + pos;
        W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
      }
      for (let i = pos >>> 2; i < 16; i++)
        W[i] = 0;
      let word = 0;
      let shift = 24;
      for (; pos < blockLen; pos++, shift -= 8)
        word |= input[start2 + pos] << shift;
      if (len >= start2 && blockLen < 64)
        W[pos >>> 2] = word | 128 << shift;
      const last = len - start2 < 56;
      if (last)
        W[15] = len * 8;
      sha256Compress(S, W);
      if (last)
        break;
    }
    const out = new Uint8Array(outputLen);
    for (let pos = 0; pos < outputLen; pos += 4)
      setBig32(out, pos, S[pos >>> 2]);
    return out;
  }
  function sha256HashOneShot(input, len, IV, outputLen) {
    const shared = !sha256OneShotBusy;
    const W = shared ? SHA256_W : new Int32Array(16);
    const S = shared ? SHA256_S : new Int32Array(8);
    if (shared)
      sha256OneShotBusy = true;
    try {
      return sha256OneShotCore(input, len, IV, outputLen, W, S);
    } finally {
      for (let i = 0; i < 16; i++)
        W[i] = 0;
      for (let i = 0; i < 8; i++)
        S[i] = 0;
      if (shared)
        sha256OneShotBusy = false;
    }
  }
  function sha256Wrap(stateful, IV) {
    const outputLen = stateful.outputLen;
    return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
  }
  var SHA2_32B = class extends HashMD {
    // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
    S;
    constructor(outputLen, IV) {
      super(64, outputLen, 8, false);
      const S = new Int32Array(8);
      S.set(IV);
      this.S = S;
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to ||= new this.constructor()).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 4)
        SHA256_W[i] = view.getInt32(offset, false);
      sha256Compress(this.S, SHA256_W);
    }
    roundClean() {
      for (let i = 0; i < 16; i++)
        SHA256_W[i] = 0;
    }
    destroy() {
      this.destroyed = true;
      this.buffer.fill(0);
      for (let i = 0; i < 8; i++)
        this.S[i] = 0;
    }
  };
  var _SHA256 = class extends SHA2_32B {
    constructor() {
      super(32, SHA256_IV);
    }
  };
  var SHA512_K = /* @__PURE__ */ (() => {
    const K = new Uint32Array(160);
    const big = BigInt;
    const _2n5 = big(2);
    const _3n3 = big(3);
    const _2_32n = big(2 ** 32);
    for (let p = 2, i = 0; i < 160; p++) {
      let d = 2;
      while (p % d)
        d++;
      if (d < p)
        continue;
      const n = big(p) << big(192);
      let y = big(Math.ceil(Math.cbrt(p) * 2 ** 40)) << big(24);
      let x;
      do {
        x = y;
        y = (_2n5 * x + n / (x * x)) / _3n3;
      } while (y < x);
      K[i++] = Number(x / _2_32n);
      K[i++] = Number(x % _2_32n);
    }
    return K;
  })();
  var SHA512_W_H = /* @__PURE__ */ new Uint32Array(16);
  var SHA512_W_L = /* @__PURE__ */ new Uint32Array(16);
  var SHA512_S = /* @__PURE__ */ new Int32Array(16);
  var sha512OneShotBusy = false;
  function sha512Compress(S, Wh, Wl) {
    let Ah = S[0] | 0;
    let Al = S[1] | 0;
    let Bh = S[2] | 0;
    let Bl = S[3] | 0;
    let Ch = S[4] | 0;
    let Cl = S[5] | 0;
    let Dh = S[6] | 0;
    let Dl = S[7] | 0;
    let Eh = S[8] | 0;
    let El = S[9] | 0;
    let Fh = S[10] | 0;
    let Fl = S[11] | 0;
    let Gh = S[12] | 0;
    let Gl = S[13] | 0;
    let Hh = S[14] | 0;
    let Hl = S[15] | 0;
    for (let i = 0; i < 80; i++) {
      const j = i & 15;
      if (i >= 16) {
        const xh = Wh[j + 1 & 15];
        const xl = Wl[j + 1 & 15];
        const yh = Wh[j + 14 & 15];
        const yl = Wl[j + 14 & 15];
        const s0h = xh >>> 1 ^ xl << 31 ^ xh >>> 8 ^ xl << 24 ^ xh >>> 7;
        const s0l = xh << 31 ^ xl >>> 1 ^ xh << 24 ^ xl >>> 8 ^ xh << 25 ^ xl >>> 7;
        const s1h = yh >>> 19 ^ yl << 13 ^ yh << 3 ^ yl >>> 29 ^ yh >>> 6;
        const s1l = yh << 13 ^ yl >>> 19 ^ yh >>> 29 ^ yl << 3 ^ yh << 26 ^ yl >>> 6;
        const lo = Wl[j + 9 & 15] + Wl[j] + (s0l >>> 0) + (s1l >>> 0);
        Wh[j] = Wh[j + 9 & 15] + Wh[j] + s0h + s1h + (lo / 2 ** 32 | 0);
        Wl[j] = lo;
      }
      const S1h = Eh >>> 14 ^ El << 18 ^ Eh >>> 18 ^ El << 14 ^ Eh << 23 ^ El >>> 9;
      const S1l = Eh << 18 ^ El >>> 14 ^ Eh << 14 ^ El >>> 18 ^ Eh >>> 9 ^ El << 23;
      const t1l = (Hl >>> 0) + SHA512_K[2 * i + 1] + Wl[j] + ((Gl ^ El & (Fl ^ Gl)) >>> 0) + (S1l >>> 0);
      const T1h = Hh + SHA512_K[2 * i] + Wh[j] + (Gh ^ Eh & (Fh ^ Gh)) + S1h;
      const S0h = Ah >>> 28 ^ Al << 4 ^ Ah << 30 ^ Al >>> 2 ^ Ah << 25 ^ Al >>> 7;
      const S0l = Ah << 4 ^ Al >>> 28 ^ Ah >>> 2 ^ Al << 30 ^ Ah >>> 7 ^ Al << 25;
      const MAJh = Ah & Bh ^ Ch & (Ah ^ Bh);
      const MAJl = Al & Bl ^ Cl & (Al ^ Bl);
      Hh = Gh;
      Hl = Gl;
      Gh = Fh;
      Gl = Fl;
      Fh = Eh;
      Fl = El;
      const el = (Dl >>> 0) + t1l;
      Eh = Dh + T1h + (el / 2 ** 32 | 0) | 0;
      El = el | 0;
      Dh = Ch;
      Dl = Cl;
      Ch = Bh;
      Cl = Bl;
      Bh = Ah;
      Bl = Al;
      const al = t1l + (S0l >>> 0) + (MAJl >>> 0);
      Ah = T1h + S0h + MAJh + (al / 2 ** 32 | 0) | 0;
      Al = al | 0;
    }
    let l = (S[1] >>> 0) + (Al >>> 0);
    S[0] += Ah + (l / 2 ** 32 | 0);
    S[1] = l;
    l = (S[3] >>> 0) + (Bl >>> 0);
    S[2] += Bh + (l / 2 ** 32 | 0);
    S[3] = l;
    l = (S[5] >>> 0) + (Cl >>> 0);
    S[4] += Ch + (l / 2 ** 32 | 0);
    S[5] = l;
    l = (S[7] >>> 0) + (Dl >>> 0);
    S[6] += Dh + (l / 2 ** 32 | 0);
    S[7] = l;
    l = (S[9] >>> 0) + (El >>> 0);
    S[8] += Eh + (l / 2 ** 32 | 0);
    S[9] = l;
    l = (S[11] >>> 0) + (Fl >>> 0);
    S[10] += Fh + (l / 2 ** 32 | 0);
    S[11] = l;
    l = (S[13] >>> 0) + (Gl >>> 0);
    S[12] += Gh + (l / 2 ** 32 | 0);
    S[13] = l;
    l = (S[15] >>> 0) + (Hl >>> 0);
    S[14] += Hh + (l / 2 ** 32 | 0);
    S[15] = l;
  }
  function sha512PaddedWord(input, len, pos) {
    if (pos + 4 <= len)
      return input[pos] << 24 | input[pos + 1] << 16 | input[pos + 2] << 8 | input[pos + 3];
    let word = 0;
    for (let k = 0; k < 4 && pos + k <= len; k++)
      word |= (pos + k < len ? input[pos + k] : 128) << 24 - 8 * k;
    return word;
  }
  function sha512OneShotCore(input, len, IV, outputLen, S, Wh, Wl) {
    S.set(IV);
    const end = len < 112 ? 128 : 256;
    for (let block = 0; block < end; block += 128) {
      for (let i = 0; i < 16; i++) {
        Wh[i] = sha512PaddedWord(input, len, block + i * 8);
        Wl[i] = sha512PaddedWord(input, len, block + i * 8 + 4);
      }
      if (block + 128 === end)
        Wl[15] = len * 8;
      sha512Compress(S, Wh, Wl);
    }
    const out = new Uint8Array(outputLen);
    for (let pos = 0; pos < outputLen; pos += 4)
      setBig32(out, pos, S[pos >>> 2]);
    return out;
  }
  function sha512HashOneShot(input, len, IV, outputLen) {
    const shared = !sha512OneShotBusy;
    const S = shared ? SHA512_S : new Int32Array(16);
    const Wh = shared ? SHA512_W_H : new Uint32Array(16);
    const Wl = shared ? SHA512_W_L : new Uint32Array(16);
    if (shared)
      sha512OneShotBusy = true;
    try {
      return sha512OneShotCore(input, len, IV, outputLen, S, Wh, Wl);
    } finally {
      clean(S, Wh, Wl);
      if (shared)
        sha512OneShotBusy = false;
    }
  }
  function sha512Wrap(stateful, IV) {
    const outputLen = stateful.outputLen;
    return _wrapShortHash(stateful, 239, (input, len) => sha512HashOneShot(input, len, IV, outputLen));
  }
  var SHA2_64B = class extends HashMD {
    // Chaining value as sixteen high/low u32 halves: Ah, Al, Bh, Bl, ..., Hh, Hl. The shared
    // compressor updates it in place, so `process()` copies no state in or out. Int32Array matches
    // the compressor's other callers (one element type at every call site).
    S;
    constructor(outputLen, IV) {
      super(128, outputLen, 16, false);
      this.S = new Int32Array(IV);
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to ||= new this.constructor()).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 8) {
        SHA512_W_H[i] = view.getUint32(offset);
        SHA512_W_L[i] = view.getUint32(offset + 4);
      }
      sha512Compress(this.S, SHA512_W_H, SHA512_W_L);
    }
    roundClean() {
      clean(SHA512_W_H, SHA512_W_L);
    }
    destroy() {
      this.destroyed = true;
      clean(this.buffer, this.S);
    }
  };
  var _SHA512 = class extends SHA2_64B {
    constructor() {
      super(64, SHA512_IV);
    }
  };
  var sha256 = /* @__PURE__ */ sha256Wrap(
    /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
    SHA256_IV
  );
  var sha512 = /* @__PURE__ */ sha512Wrap(
    /* @__PURE__ */ _createHasher(() => new _SHA512(), /* @__PURE__ */ oidNist(3)),
    SHA512_IV
  );

  // core/node_modules/@noble/curves/utils.js
  function aarray(item, title, inner = () => {
  }) {
    if (!Array.isArray(item))
      throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
    for (let i = 0; i < item.length; i++)
      inner(item[i], `${title}[${i}]`);
    return item;
  }
  var abytes2 = (value, length, title) => abytes(value, length, title);
  var anumber2 = anumber;
  function aobject2(value, title = "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value) || ArrayBuffer.isView(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
    return value;
  }
  var hasOwn2 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function _getOwnOption(options, key) {
    const o = options;
    if (hasOwn2(o, key))
      return options[key];
    if (!(key in o))
      return void 0;
    for (let p = Object.getPrototypeOf(o); p !== null; p = Object.getPrototypeOf(p)) {
      if (!hasOwn2(p, key))
        continue;
      if (p === Object.prototype)
        return void 0;
      throw new TypeError(`param "${String(key)}" is invalid: expected own property`);
    }
    return void 0;
  }
  function afunction(value, title) {
    if (typeof value !== "function")
      throw new TypeError(`"${title}" is invalid: expected function, got ${typeof value}`);
    return value;
  }
  var bytesToHex2 = bytesToHex;
  var concatBytes2 = (...arrays) => concatBytes(...arrays);
  var hexToBytes2 = (hex2) => hexToBytes(hex2);
  var isBytes2 = isBytes;
  var randomBytes2 = (bytesLength) => randomBytes(bytesLength);
  var _0n = /* @__PURE__ */ BigInt(0);
  var _1n = /* @__PURE__ */ BigInt(1);
  var atitle2 = (title) => title ? `"${title}" ` : "";
  function abool2(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abignumber(n) {
    if (typeof n === "bigint") {
      if (!isPosBig(n))
        throw new RangeError("positive bigint expected, got " + n);
    } else
      anumber2(n);
    return n;
  }
  function asafenumber(value, title = "") {
    if (typeof value !== "number") {
      const prefix = title && `"${title}" `;
      throw new TypeError(prefix + "expected number, got type=" + typeof value);
    }
    if (!Number.isSafeInteger(value)) {
      const prefix = title && `"${title}" `;
      throw new RangeError(prefix + "expected safe integer, got " + value);
    }
  }
  function hexToNumber(hex2) {
    if (typeof hex2 !== "string")
      throw new TypeError("hex string expected, got " + typeof hex2);
    return hex2 === "" ? _0n : BigInt("0x" + hex2);
  }
  function bytesToNumberBE(bytes) {
    return hexToNumber(bytesToHex(bytes));
  }
  function bytesToNumberLE(bytes) {
    return hexToNumber(bytesToHex(copyBytes(abytes(bytes)).reverse()));
  }
  function numberToBytesBE(n, len) {
    anumber(len);
    if (len === 0)
      throw new Error("zero output length is invalid");
    n = abignumber(n);
    const expectedLen = len * 2;
    const hex2 = n.toString(16);
    if (hex2.length > expectedLen)
      throw new RangeError("number is too large");
    return hexToBytes(hex2.padStart(expectedLen, "0"));
  }
  function numberToBytesLE(n, len) {
    return numberToBytesBE(n, len).reverse();
  }
  function copyBytes(bytes) {
    return Uint8Array.from(abytes2(bytes));
  }
  function isPosBig(n) {
    return typeof n === "bigint" && _0n <= n;
  }
  function inRange(n, min, max) {
    return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
  }
  function aInRange(title, n, min, max) {
    if (!inRange(n, min, max))
      throw new RangeError("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
  }
  function bitLen(n) {
    if (n < _0n)
      throw new Error("expected non-negative bigint, got " + n);
    return n === _0n ? 0 : n.toString(2).length;
  }
  var bitMask = (n) => {
    anumber2(n, "n");
    return (_1n << BigInt(n)) - _1n;
  };
  function validateObject(object, fields = {}, optFields = {}, title = "object") {
    aobject2(object, title);
    aobject2(fields, "fields");
    aobject2(optFields, "optFields");
    function checkField(fieldName, expectedType, isOpt) {
      const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
      let val;
      if (!isOpt && expectedType === "function") {
        val = object[fieldName];
      } else {
        try {
          val = _getOwnOption(object, fieldName);
        } catch {
          throw new TypeError(`${label} is invalid: expected own property`);
        }
      }
      if (isOpt && val === void 0)
        return;
      const current = typeof val;
      if (current !== expectedType || val === null)
        throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
    }
    const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
    iter(fields, false);
    iter(optFields, true);
  }

  // core/node_modules/@noble/curves/abstract/modular.js
  var _0n2 = /* @__PURE__ */ BigInt(0);
  var _1n2 = /* @__PURE__ */ BigInt(1);
  var _2n = /* @__PURE__ */ BigInt(2);
  var _3n = /* @__PURE__ */ BigInt(3);
  var _4n = /* @__PURE__ */ BigInt(4);
  var _5n = /* @__PURE__ */ BigInt(5);
  var _7n = /* @__PURE__ */ BigInt(7);
  var _8n = /* @__PURE__ */ BigInt(8);
  var _9n = /* @__PURE__ */ BigInt(9);
  var _15n = /* @__PURE__ */ BigInt(15);
  var _16n = /* @__PURE__ */ BigInt(16);
  var POW_WINDOWED_MIN = /* @__PURE__ */ BigInt("0x10000000000000000");
  function mod(a, b) {
    if (b <= _0n2)
      throw new Error("mod: expected positive modulus, got " + b);
    const result = a % b;
    return result >= _0n2 ? result : b + result;
  }
  function pow(num, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow: expected modulus > 1, got " + modulo);
    if (typeof power !== "bigint")
      throw new TypeError("invalid exponent: expected bigint, got " + typeof power);
    if (power < _0n2)
      throw new Error("invalid exponent, negatives unsupported");
    if (power === _0n2)
      return _1n2;
    if (power === _1n2)
      return num;
    let d = num % modulo;
    if (d < _0n2)
      d += modulo;
    if (power < POW_WINDOWED_MIN) {
      let p2 = _1n2;
      while (power > _0n2) {
        if (power & _1n2)
          p2 = p2 * d % modulo;
        d = d * d % modulo;
        power >>= _1n2;
      }
      return p2;
    }
    const digits = [];
    while (power > _0n2) {
      digits.push(Number(power & _15n));
      power >>= _4n;
    }
    const table = new Array(16);
    table[0] = _1n2;
    table[1] = d;
    for (let i = 2; i < 16; i++)
      table[i] = table[i - 1] * d % modulo;
    let p = table[digits[digits.length - 1]];
    for (let w = digits.length - 2; w >= 0; w--) {
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      const digit = digits[w];
      if (digit !== 0)
        p = p * table[digit] % modulo;
    }
    return p;
  }
  function pow2(x, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow2: expected modulus > 1, got " + modulo);
    if (power < _0n2)
      throw new Error("pow2: expected non-negative exponent, got " + power);
    let res = x;
    while (power-- > _0n2) {
      res *= res;
      res %= modulo;
    }
    return res;
  }
  function invert(number, modulo) {
    if (number === _0n2)
      throw new Error("invert: expected non-zero number");
    if (modulo <= _1n2)
      throw new Error("invert: expected modulus > 1, got " + modulo);
    let a = mod(number, modulo);
    let b = modulo;
    let x = _0n2, u = _1n2;
    while (a !== _0n2) {
      const q = b / a;
      const r = b - a * q;
      const m = x - u * q;
      b = a, a = r, x = u, u = m;
    }
    const gcd = b;
    if (gcd !== _1n2)
      throw new Error("invert: does not exist");
    return mod(x, modulo);
  }
  function assertIsSquare(Fp2, root, n) {
    const F2 = Fp2;
    if (!F2.eql(F2.sqr(root), n))
      throw new Error("Cannot find square root");
  }
  function aoddModulus(order, fnName) {
    if ((order & _1n2) === _0n2)
      throw new Error(fnName + ": expected odd modulus, got " + order);
  }
  function sqrt3mod4(Fp2, n) {
    const F2 = Fp2;
    const p1div4 = (F2.ORDER + _1n2) / _4n;
    const root = F2.pow(n, p1div4);
    assertIsSquare(F2, root, n);
    return root;
  }
  function sqrt5mod8(Fp2, n) {
    const F2 = Fp2;
    const p5div8 = (F2.ORDER - _5n) / _8n;
    const n2 = F2.mul(n, _2n);
    const v = F2.pow(n2, p5div8);
    const nv = F2.mul(n, v);
    const i = F2.mul(F2.mul(nv, _2n), v);
    const root = F2.mul(nv, F2.sub(i, F2.ONE));
    assertIsSquare(F2, root, n);
    return root;
  }
  function sqrt9mod16(P2) {
    const Fp_ = Field(P2);
    const tn = tonelliShanks(P2);
    const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
    const c2 = tn(Fp_, c1);
    const c3 = tn(Fp_, Fp_.neg(c1));
    const c4 = (P2 + _7n) / _16n;
    return ((Fp2, n) => {
      const F2 = Fp2;
      let tv1 = F2.pow(n, c4);
      let tv2 = F2.mul(tv1, c1);
      const tv3 = F2.mul(tv1, c2);
      const tv4 = F2.mul(tv1, c3);
      const e1 = F2.eql(F2.sqr(tv2), n);
      const e2 = F2.eql(F2.sqr(tv3), n);
      tv1 = F2.cmov(tv1, tv2, e1);
      tv2 = F2.cmov(tv4, tv3, e2);
      const e3 = F2.eql(F2.sqr(tv2), n);
      const root = F2.cmov(tv1, tv2, e3);
      assertIsSquare(F2, root, n);
      return root;
    });
  }
  function tonelliShanks(P2) {
    if (P2 < _3n)
      throw new Error("sqrt is not defined for small field");
    aoddModulus(P2, "tonelliShanks");
    let Q2 = P2 - _1n2;
    let S = 0;
    while (Q2 % _2n === _0n2) {
      Q2 /= _2n;
      S++;
    }
    let Z = _2n;
    const _Fp = Field(P2);
    while (FpLegendre(_Fp, Z) === 1) {
      if (Z++ > 1e3)
        throw new Error("Cannot find square root: probably non-prime P");
    }
    if (S === 1)
      return sqrt3mod4;
    let cc = _Fp.pow(Z, Q2);
    const Q1div2 = (Q2 + _1n2) / _2n;
    return function tonelliSlow(Fp2, n) {
      const F2 = Fp2;
      if (F2.is0(n))
        return n;
      if (FpLegendre(F2, n) !== 1)
        throw new Error("Cannot find square root");
      let M = S;
      let c = F2.mul(F2.ONE, cc);
      let t = F2.pow(n, Q2);
      let R = F2.pow(n, Q1div2);
      while (!F2.eql(t, F2.ONE)) {
        if (F2.is0(t))
          throw new Error("Cannot find square root: probably non-prime P");
        let i = 1;
        let t_tmp = F2.sqr(t);
        while (!F2.eql(t_tmp, F2.ONE)) {
          i++;
          t_tmp = F2.sqr(t_tmp);
          if (i === M)
            throw new Error("Cannot find square root");
        }
        const exponent = _1n2 << BigInt(M - i - 1);
        const b = F2.pow(c, exponent);
        M = i;
        c = F2.sqr(b);
        t = F2.mul(t, c);
        R = F2.mul(R, b);
      }
      return R;
    };
  }
  function FpSqrt(P2) {
    aoddModulus(P2, "Fp.sqrt");
    if (P2 % _4n === _3n)
      return sqrt3mod4;
    if (P2 % _8n === _5n)
      return sqrt5mod8;
    if (P2 % _16n === _9n)
      return sqrt9mod16(P2);
    return tonelliShanks(P2);
  }
  var isNegativeLE = (num, modulo) => (mod(num, modulo) & _1n2) === _1n2;
  var FIELD_FIELDS = [
    "create",
    "isValid",
    "is0",
    "neg",
    "inv",
    "sqrt",
    "sqr",
    "eql",
    "add",
    "sub",
    "mul",
    "pow",
    "div",
    "addN",
    "subN",
    "mulN",
    "sqrN"
  ];
  function validateField(field) {
    aobject2(field, "field");
    if (typeof field.ORDER !== "bigint")
      throw new TypeError('param "ORDER" is invalid: expected bigint, got ' + typeof field.ORDER);
    asafenumber(field.BYTES, "BYTES");
    asafenumber(field.BITS, "BITS");
    for (const name of FIELD_FIELDS)
      afunction(field[name], "field." + name);
    if (field.BYTES < 1 || field.BITS < 1)
      throw new Error("invalid field: expected BYTES/BITS > 0");
    if (field.ORDER <= _1n2)
      throw new Error("invalid field: expected ORDER > 1, got " + field.ORDER);
    return field;
  }
  function FpInvertBatch(Fp2, nums, passZero = false) {
    validateField(Fp2);
    aarray(nums, "nums");
    abool2(passZero, "passZero");
    const F2 = Fp2;
    const inverted = new Array(nums.length).fill(passZero ? F2.ZERO : void 0);
    const multipliedAcc = nums.reduce((acc, num, i) => {
      if (F2.is0(num))
        return acc;
      inverted[i] = acc;
      return F2.mul(acc, num);
    }, F2.ONE);
    const invertedAcc = F2.inv(multipliedAcc);
    nums.reduceRight((acc, num, i) => {
      if (F2.is0(num))
        return acc;
      inverted[i] = F2.mul(acc, inverted[i]);
      return F2.mul(acc, num);
    }, invertedAcc);
    return inverted;
  }
  function FpLegendre(Fp2, n) {
    validateField(Fp2);
    const F2 = Fp2;
    aoddModulus(F2.ORDER, "FpLegendre");
    const p1mod2 = (F2.ORDER - _1n2) / _2n;
    const powered = F2.pow(n, p1mod2);
    const yes = F2.eql(powered, F2.ONE);
    const zero = F2.eql(powered, F2.ZERO);
    const no = F2.eql(powered, F2.neg(F2.ONE));
    if (!yes && !zero && !no)
      throw new Error("invalid Legendre symbol result");
    return yes ? 1 : zero ? 0 : -1;
  }
  function nLength(n, nBitLength) {
    if (nBitLength !== void 0)
      anumber2(nBitLength);
    if (n <= _0n2)
      throw new Error("invalid n length: expected positive n, got " + n);
    if (nBitLength !== void 0 && nBitLength < 1)
      throw new Error("invalid n length: expected positive bit length, got " + nBitLength);
    const bits = bitLen(n);
    if (nBitLength !== void 0 && nBitLength < bits)
      throw new Error(`invalid n length: expected nBitLength (${nBitLength}) >= bitLen(n) (${bits})`);
    const _nBitLength = nBitLength !== void 0 ? nBitLength : bits;
    const nByteLength = Math.ceil(_nBitLength / 8);
    return { nBitLength: _nBitLength, nByteLength };
  }
  var FIELD_SQRT = /* @__PURE__ */ new WeakMap();
  var _Field = class {
    ORDER;
    BITS;
    BYTES;
    isLE;
    ZERO = _0n2;
    ONE = _1n2;
    _lengths;
    _mod;
    constructor(ORDER, opts = {}) {
      if (ORDER <= _1n2)
        throw new Error("invalid field: expected ORDER > 1, got " + ORDER);
      let _nbitLength = void 0;
      this.isLE = false;
      validateObject(opts, {}, {
        BITS: "number",
        sqrt: "function",
        isLE: "boolean",
        allowedLengths: "object",
        modFromBytes: "boolean"
      });
      const BITS = _getOwnOption(opts, "BITS");
      const sqrt = _getOwnOption(opts, "sqrt");
      const isLE3 = _getOwnOption(opts, "isLE");
      const allowedLengths = _getOwnOption(opts, "allowedLengths");
      const modFromBytes = _getOwnOption(opts, "modFromBytes");
      if (typeof BITS === "number")
        _nbitLength = BITS;
      if (typeof sqrt === "function")
        Object.defineProperty(this, "sqrt", { value: sqrt, enumerable: true });
      if (typeof isLE3 === "boolean")
        this.isLE = isLE3;
      if (allowedLengths)
        this._lengths = Object.freeze(allowedLengths.slice());
      if (typeof modFromBytes === "boolean")
        this._mod = modFromBytes;
      const { nBitLength, nByteLength } = nLength(ORDER, _nbitLength);
      if (nByteLength > 2048)
        throw new Error("invalid field: expected ORDER of <= 2048 bytes");
      this.ORDER = ORDER;
      this.BITS = nBitLength;
      this.BYTES = nByteLength;
      Object.freeze(this);
    }
    create(num) {
      return mod(num, this.ORDER);
    }
    isValid(num) {
      if (typeof num !== "bigint")
        throw new TypeError("invalid field element: expected bigint, got " + typeof num);
      return _0n2 <= num && num < this.ORDER;
    }
    is0(num) {
      return num === _0n2;
    }
    // is valid and invertible
    isValidNot0(num) {
      return !this.is0(num) && this.isValid(num);
    }
    isOdd(num) {
      return (num & _1n2) === _1n2;
    }
    neg(num) {
      return mod(-num, this.ORDER);
    }
    eql(lhs, rhs) {
      return lhs === rhs;
    }
    sqr(num) {
      return mod(num * num, this.ORDER);
    }
    add(lhs, rhs) {
      return mod(lhs + rhs, this.ORDER);
    }
    sub(lhs, rhs) {
      return mod(lhs - rhs, this.ORDER);
    }
    mul(lhs, rhs) {
      return mod(lhs * rhs, this.ORDER);
    }
    pow(num, power) {
      return pow(num, power, this.ORDER);
    }
    div(lhs, rhs) {
      return mod(lhs * invert(rhs, this.ORDER), this.ORDER);
    }
    // Same as above, but doesn't normalize
    sqrN(num) {
      return num * num;
    }
    addN(lhs, rhs) {
      return lhs + rhs;
    }
    subN(lhs, rhs) {
      return lhs - rhs;
    }
    mulN(lhs, rhs) {
      return lhs * rhs;
    }
    inv(num) {
      return invert(num, this.ORDER);
    }
    sqrt(num) {
      let sqrt = FIELD_SQRT.get(this);
      if (!sqrt)
        FIELD_SQRT.set(this, sqrt = FpSqrt(this.ORDER));
      return sqrt(this, num);
    }
    toBytes(num) {
      return this.isLE ? numberToBytesLE(num, this.BYTES) : numberToBytesBE(num, this.BYTES);
    }
    fromBytes(bytes, skipValidation = false) {
      abytes2(bytes);
      abool2(skipValidation, "skipValidation");
      const { _lengths: allowedLengths, BYTES, isLE: isLE3, ORDER, _mod: modFromBytes } = this;
      if (allowedLengths) {
        if (bytes.length < 1 || !allowedLengths.includes(bytes.length) || bytes.length > BYTES) {
          throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
        }
        const padded = new Uint8Array(BYTES);
        padded.set(bytes, isLE3 ? 0 : padded.length - bytes.length);
        bytes = padded;
      }
      if (bytes.length !== BYTES)
        throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
      let scalar = isLE3 ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
      if (modFromBytes)
        scalar = mod(scalar, ORDER);
      if (!skipValidation) {
        if (!this.isValid(scalar))
          throw new Error("invalid field element: outside of range 0..ORDER");
      }
      return scalar;
    }
    // TODO: we don't need it here, move out to separate fn
    invertBatch(lst) {
      return FpInvertBatch(this, lst, true);
    }
    // We can't move this out because Fp6, Fp12 implement it
    // and it's unclear what to return in there.
    cmov(a, b, condition) {
      abool2(condition, "condition");
      return condition ? b : a;
    }
  };
  function Field(ORDER, opts = {}) {
    Object.freeze(_Field.prototype);
    return new _Field(ORDER, opts);
  }

  // core/node_modules/@noble/curves/abstract/curve.js
  var _0n3 = /* @__PURE__ */ BigInt(0);
  var _1n3 = /* @__PURE__ */ BigInt(1);
  var _4n2 = /* @__PURE__ */ BigInt(4);
  var BLIND_BYTES = 16;
  var BLIND_BITS = 128;
  var FW_WINDOW = 5;
  var TABLE_BYTES_MAX = /* @__PURE__ */ (() => 2 ** 31)();
  function validatePointCons(Point) {
    const pc = Point;
    if (typeof pc !== "function")
      throw new TypeError('"Point" expected constructor, got type=' + typeof Point);
    afunction(pc.fromAffine, "Point.fromAffine");
    afunction(pc.fromBytes, "Point.fromBytes");
    afunction(pc.fromHex, "Point.fromHex");
    aobject2(pc.BASE, "Point.BASE");
    aobject2(pc.ZERO, "Point.ZERO");
    validateField(pc.Fp);
    validateField(pc.Fn);
  }
  function normalizeZ(c, points) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
    return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
  }
  function validateW(W, bits, min = 1) {
    anumber2(W, "windowSize");
    if (W < min || W > bits)
      throw new RangeError("invalid window size, expected [" + min + ".." + bits + "], got W=" + W);
  }
  function validateTableBytes(numPoints, fpBytes) {
    const bytes = numPoints * (4 * fpBytes + 128);
    if (bytes > TABLE_BYTES_MAX)
      throw new RangeError("invalid window size: table would need ~" + Math.ceil(bytes / 2 ** 20) + " MiB, max " + TABLE_BYTES_MAX / 2 ** 20 + " MiB");
  }
  function probeRandomBytes(randomBytes5, length) {
    if (randomBytes5 === void 0)
      return void 0;
    afunction(randomBytes5, "randomBytes");
    try {
      const probe = randomBytes5(length);
      if (!isBytes2(probe) || probe.length !== length)
        return void 0;
    } catch {
      return void 0;
    }
    return randomBytes5;
  }
  function validateMSMPoints(points, c) {
    aarray(points, "points");
    points.forEach((p, i) => {
      if (!(p instanceof c))
        throw new Error("invalid point at index " + i);
    });
  }
  function validateMSMScalars(scalars, field, maxScalar) {
    if (!Array.isArray(scalars))
      throw new Error("array of scalars expected");
    scalars.forEach((s, i) => {
      const ok = maxScalar === void 0 ? field.isValid(s) : isPosBig(s) && s < maxScalar;
      if (!ok)
        throw new Error("invalid scalar at index " + i);
    });
  }
  var pointWindowSizes = /* @__PURE__ */ new WeakMap();
  function getWindowSize(P2) {
    return pointWindowSizes.get(P2) || 1;
  }
  function oddMultiples(p, size) {
    const dbl = p.double();
    const t = [p];
    for (let j = 1; j < size; j++)
      t.push(t[j - 1].add(dbl));
    return t;
  }
  function wnafDigits(n, W) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const d = [];
    while (n > _0n3) {
      let w = 0;
      if (n & _1n3) {
        w = Number(n & mask);
        if (w >= half)
          w -= size;
        n -= BigInt(w);
      }
      d.push(w);
      n >>= _1n3;
    }
    return d;
  }
  function signedWindowDigits(n, W, windows) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const shiftBy = BigInt(W);
    const d = [];
    for (let w = 0; w < windows; w++) {
      let v = Number(n & mask);
      n >>= shiftBy;
      if (v > half) {
        v -= size;
        n += _1n3;
      }
      d.push(v);
    }
    if (n !== _0n3)
      throw new Error("invalid wnaf");
    return d;
  }
  function wnafWalk(zero, tables, digits) {
    let max = 0;
    for (const d of digits)
      max = Math.max(max, d.length);
    let acc = zero;
    for (let bit = max - 1; bit >= 0; bit--) {
      if (bit !== max - 1)
        acc = acc.double();
      for (let i = 0; i < digits.length; i++) {
        const w = digits[i][bit];
        if (w) {
          const item = tables[i][Math.abs(w) - 1 >> 1];
          acc = acc.add(w < 0 ? item.negate() : item);
        }
      }
    }
    return acc;
  }
  var ScalarMultiplier = class {
    Point;
    BASE;
    ZERO;
    randomBytes;
    wnafPrecomputes = /* @__PURE__ */ new WeakMap();
    baseCanBeBlinded;
    bits;
    // Parametrized with a given Point class (not individual point)
    constructor(Point, randomBytes5) {
      validatePointCons(Point);
      this.randomBytes = probeRandomBytes(randomBytes5, BLIND_BYTES);
      this.Point = Point;
      this.BASE = Point.BASE;
      this.ZERO = Point.ZERO;
      this.bits = Point.Fn.BITS;
    }
    /**
     * Creates a signed fixed-window wNAF precomputation table: for every window w, the
     * multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P`, flattened. All doublings are baked into the table,
     * so cached multiplication is additions-only. `windows = ceil(bits/W) + 1`: the extra
     * window absorbs the final carry of signed-digit recoding.
     * For a 256-bit curve and W=6, the table is 44⋅32 = 1408 points.
     * @param point - Point instance
     * @param W - window size
     * @param bits - scalar bitlength the table must cover
     */
    buildWnafTable(point, W, bits) {
      const windows = Math.ceil(bits / W) + 1;
      const half = 2 ** (W - 1);
      const comp = [];
      let base = point;
      for (let w = 0; w < windows; w++) {
        let acc = base;
        for (let i = 0; i < half; i++) {
          comp.push(acc);
          acc = acc.add(base);
        }
        base = comp[comp.length - 1].double();
      }
      return { W, bits, windows, comp };
    }
    /**
     * Implements ec multiplication using precomputed signed fixed-window wNAF tables.
     * Constant-time: fixed window count with one table addition per window — zero digits feed
     * the fake accumulator — and no doublings; the lookup scans the whole window slice.
     * Scalar bounds are validated by the public entry points ({@link ScalarMultiplier.mulCT},
     * {@link ScalarMultiplier.mulCTBlinded}, {@link ScalarMultiplier.mulUnsafe});
     * signedWindowDigits throws if `n` exceeds the table.
     * @returns real and fake (for const-time) points
     */
    wnafCachedCT(precomputes, n) {
      const { W, windows, comp } = precomputes;
      const half = 2 ** (W - 1);
      const digits = signedWindowDigits(n, W, windows);
      let p = this.ZERO;
      let f = this.BASE;
      for (let w = 0; w < windows; w++) {
        const digit = digits[w];
        const start2 = w * half;
        const idx = Math.abs(digit) - 1;
        let sel = comp[start2];
        for (let i = 1; i < half; i++)
          sel = i === idx ? comp[start2 + i] : sel;
        const neg = sel.negate();
        if (digit === 0)
          f = f.add(comp[start2]);
        else
          p = p.add(digit < 0 ? neg : sel);
      }
      return { p, f };
    }
    // Cache key is point identity plus (W, bits); at most two entries exist per point (public-width
    // `Fn.BITS` and blinded `Fn.BITS + BLIND_BITS`). Callers must not reuse the same point with
    // incompatible `transform(...)` layouts and expect a separate cache entry.
    getWnafPrecomputes(W, point, bits, transform) {
      let entries = this.wnafPrecomputes.get(point);
      let comp = entries?.find((entry) => entry.W === W && entry.bits === bits);
      if (!comp) {
        comp = this.buildWnafTable(point, W, bits);
        if (typeof transform === "function")
          comp = { ...comp, comp: transform(comp.comp) };
        if (!entries) {
          entries = [];
          this.wnafPrecomputes.set(point, entries);
        }
        entries.push(comp);
      }
      return comp;
    }
    assertPoint(point) {
      if (!(point instanceof this.Point))
        throw new TypeError('"point" expected Point instance, got type=' + typeof point);
    }
    // Shared prologue of the constant-time entry points. Rejects scalar 0: in key/signature-style
    // callers a zero scalar means broken upstream plumbing, and concrete Points already reject it.
    // Uses inRange instead of Fn.isValidNot0: validateField() only certifies the arithmetic subset.
    validateMulInput(point, scalar) {
      this.assertPoint(point);
      if (!inRange(scalar, _1n3, this.Point.Fn.ORDER))
        throw new Error("invalid scalar");
    }
    // Constant-time dispatch shared by mulCT / mulCTBlinded. Un-precomputed points (W===1, e.g.
    // ECDH peer keys) skip building a throwaway cached table in favor of a small fixed-window
    // multiply. `n` must be < 2^bits.
    runCT(point, n, bits, transform) {
      const W = getWindowSize(point);
      if (W === 1)
        return this.fixedWindowCT(point, n, bits);
      return this.wnafCachedCT(this.getWnafPrecomputes(W, point, bits, transform), n);
    }
    mulCT(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      return this.runCT(point, scalar, this.bits, transform);
    }
    mulCTBlinded(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      if (this.randomBytes === void 0)
        throw new Error("randomBytes is required for scalar blinding");
      const bits = this.Point.Fn.BITS + BLIND_BITS;
      const blind = this.randomBytes(BLIND_BYTES);
      if (!isBytes2(blind) || blind.length !== BLIND_BYTES)
        throw new Error("randomBytes returned invalid byte array");
      blind[0] = blind[0] & 63 | 128;
      const n = scalar + bytesToNumberBE(blind) * this.Point.Fn.ORDER;
      return this.runCT(point, n, bits, transform);
    }
    /**
     * Constant-time multiplication `n*point` for an un-precomputed point, via a small fixed window.
     * A cached wNAF table only pays off when reused; a flat 2^FW_WINDOW table (`size-1` adds) is
     * far cheaper to build for a single use. The point-operation sequence is independent of `n`:
     * build the table, then per window exactly FW_WINDOW doublings, a data-oblivious scan over
     * every table entry, and one addition (adds the identity when the window digit is 0 — never
     * skipped).
     *
     * `n` must be `< 2^bits`. Assumes complete addition (adding the identity costs the same as any
     * add), which holds for the Weierstrass/Edwards point types used here. The table is left in
     * projective form (no normalizeZ): normalizing this small a table costs more than the
     * mixed-add savings it would buy for a single multiply.
     * @returns real point `p`; `f` duplicates it only to match {@link wnafCachedCT}'s return shape
     * (this path needs no fake accumulator — its op-count is already scalar-independent).
     */
    fixedWindowCT(point, n, bits) {
      const W = FW_WINDOW;
      const size = 1 << W;
      const mask = bitMask(W);
      const table = new Array(size);
      table[0] = this.ZERO;
      for (let i = 1; i < size; i++)
        table[i] = table[i - 1].add(point);
      const windows = Math.ceil(bits / W);
      let acc = this.ZERO;
      for (let window2 = windows - 1; window2 >= 0; window2--) {
        if (window2 !== windows - 1)
          for (let d = 0; d < W; d++)
            acc = acc.double();
        const digit = Number(n >> BigInt(window2 * W) & mask);
        let sel = table[0];
        for (let i = 1; i < size; i++)
          sel = i === digit ? table[i] : sel;
        acc = acc.add(sel);
      }
      return { p: acc, f: acc };
    }
    shouldBlind(point, cofactor) {
      if (this.randomBytes === void 0)
        return false;
      if (cofactor === _1n3)
        return true;
      if (point !== this.BASE)
        return false;
      if (this.baseCanBeBlinded === void 0)
        this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0();
      return this.baseCanBeBlinded;
    }
    mulSecret(point, scalar, cofactor, transform) {
      return this.shouldBlind(point, cofactor) ? this.mulCTBlinded(point, scalar, transform) : this.mulCT(point, scalar, transform);
    }
    mulUnsafe(point, scalar, transform) {
      this.assertPoint(point);
      if (!isPosBig(scalar))
        throw new Error("invalid scalar");
      const W = getWindowSize(point);
      if (W === 1 || scalar >= this.Point.Fn.ORDER)
        return mulAddUnsafe(this.Point, [point], [scalar], true);
      const precomputes = this.getWnafPrecomputes(W, point, this.bits, transform);
      return this.wnafCachedCT(precomputes, scalar).p;
    }
    // Remembers the window size used for precomputed wNAF multiplication of the given point
    // and drops any previously built tables. Usually only the base point is precomputed.
    // W=1 resets the point to the un-precomputed (table-less) paths.
    // W is additionally capped so tables stay under ~2 GiB ({@link TABLE_BYTES_MAX}).
    setWindowSize(point, W) {
      this.assertPoint(point);
      validateW(W, this.bits);
      const windows = Math.ceil((this.bits + BLIND_BITS) / W) + 1;
      validateTableBytes(windows * 2 ** (W - 1), this.Point.Fp.BYTES);
      pointWindowSizes.set(point, W);
      this.wnafPrecomputes.delete(point);
    }
    // True when a window size is set: tables themselves are built lazily on first multiply.
    hasWindowSize(point) {
      return getWindowSize(point) !== 1;
    }
  };
  function mulAddUnsafe(c, points, scalars, allowOversized = false) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    abool2(allowOversized, "allowOversized");
    validateMSMScalars(scalars, c.Fn, allowOversized ? c.Fn.ORDER ** _4n2 : void 0);
    if (points.length !== scalars.length)
      throw new Error("arrays of points and scalars must have equal length");
    const tables = points.map((p) => oddMultiples(p, 4));
    const digits = scalars.map((n) => wnafDigits(n, 4));
    return wnafWalk(c.ZERO, tables, digits);
  }
  function createField(order, field, isLE3) {
    if (field) {
      if (field.ORDER !== order)
        throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
      validateField(field);
      return field;
    } else {
      return Field(order, { isLE: isLE3 });
    }
  }
  function createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
    if (type !== "weierstrass" && type !== "edwards")
      throw new Error('expected curve type "weierstrass" or "edwards"');
    if (FpFnLE === void 0)
      FpFnLE = type === "edwards";
    if (!CURVE || typeof CURVE !== "object")
      throw new Error(`expected valid ${type} CURVE object`);
    validateObject(curveOpts);
    const _b = type === "weierstrass" ? "b" : "d";
    const own = {};
    for (const p of ["p", "n", "h", "Gx", "Gy", "a", _b]) {
      const val = _getOwnOption(CURVE, p);
      if (val !== void 0)
        own[p] = val;
    }
    for (const p of ["p", "n", "h"]) {
      const val = own[p];
      if (!(isPosBig(val) && val !== _0n3))
        throw new Error(`CURVE.${p} must be positive bigint`);
    }
    const Fp2 = createField(own.p, _getOwnOption(curveOpts, "Fp"), FpFnLE);
    const Fn = createField(own.n, _getOwnOption(curveOpts, "Fn"), FpFnLE);
    for (const p of ["Gx", "Gy", "a", _b]) {
      if (!Fp2.isValid(own[p]))
        throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
    }
    CURVE = Object.freeze({ ...CURVE, ...own });
    return { CURVE, Fp: Fp2, Fn };
  }
  function createKeygen(randomSecretKey, getPublicKey) {
    return function keygen(seed) {
      const secretKey = randomSecretKey(seed);
      return { secretKey, publicKey: getPublicKey(secretKey) };
    };
  }

  // core/node_modules/@noble/curves/abstract/edwards.js
  var _0n4 = /* @__PURE__ */ BigInt(0);
  var _1n4 = /* @__PURE__ */ BigInt(1);
  var _2n2 = /* @__PURE__ */ BigInt(2);
  var _4n3 = /* @__PURE__ */ BigInt(4);
  var _8n2 = /* @__PURE__ */ BigInt(8);
  function isEdValidXY(Fp2, CURVE, x, y) {
    const x2 = Fp2.sqr(x);
    const y2 = Fp2.sqr(y);
    const left = Fp2.add(Fp2.mul(CURVE.a, x2), y2);
    const right = Fp2.add(Fp2.ONE, Fp2.mul(CURVE.d, Fp2.mul(x2, y2)));
    return Fp2.eql(left, right);
  }
  function edwards(params, extraOpts = {}) {
    validateObject(extraOpts, {}, { FpFnLE: "boolean" }, "extraOpts");
    const opts = extraOpts;
    const validated = createCurveFields("edwards", params, opts, _getOwnOption(opts, "FpFnLE"));
    const { Fp: Fp2, Fn } = validated;
    let CURVE = validated.CURVE;
    const { h: cofactor } = CURVE;
    if (FpLegendre(Fp2, CURVE.a) !== 1)
      throw new Error("edwards: CURVE.a must be a square in Fp for complete addition formulas");
    if (FpLegendre(Fp2, CURVE.d) !== -1)
      throw new Error("edwards: CURVE.d must be a non-square in Fp for complete addition formulas");
    validateObject(opts, {}, { uvRatio: "function", randomBytes: "function" });
    const randomBytes5 = _getOwnOption(opts, "randomBytes") ?? randomBytes2;
    const uvRatioOpt = _getOwnOption(opts, "uvRatio");
    const MASK = _2n2 << BigInt(Fp2.BYTES * 8) - _1n4;
    if (!Fp2.isLE)
      throw new RangeError("edwards: Fp must be little-endian");
    if (Fp2.ORDER >= MASK >> _1n4)
      throw new RangeError("edwards: Fp needs a spare top bit for the sign of x, use wider Fp");
    function isOdd(n) {
      if (!Fp2.isOdd)
        throw new Error("Field does not have .isOdd()");
      return Fp2.isOdd(n);
    }
    const uvRatio2 = uvRatioOpt === void 0 ? (u, v) => {
      try {
        return { isValid: true, value: Fp2.sqrt(Fp2.div(u, v)) };
      } catch (e) {
        return { isValid: false, value: _0n4 };
      }
    } : uvRatioOpt;
    if (!isEdValidXY(Fp2, CURVE, CURVE.Gx, CURVE.Gy))
      throw new Error("bad curve params: generator point");
    const mulA = Fp2.eql(CURVE.a, Fp2.neg(Fp2.ONE)) ? (x) => Fp2.neg(x) : Fp2.eql(CURVE.a, Fp2.ONE) ? (x) => x : (x) => Fp2.mul(CURVE.a, x);
    function acoord(title, n, banZero = false) {
      const min = banZero ? _1n4 : _0n4;
      aInRange("coordinate " + title, n, min, Fp2.ORDER);
      return n;
    }
    function aedpoint(other) {
      if (!(other instanceof Point))
        throw new Error("EdwardsPoint expected");
    }
    class Point {
      static BASE = new Point(CURVE.Gx, CURVE.Gy, Fp2.ONE, Fp2.mul(CURVE.Gx, CURVE.Gy));
      static ZERO = new Point(Fp2.ZERO, Fp2.ONE, Fp2.ONE, Fp2.ZERO);
      static Fp = Fp2;
      static Fn = Fn;
      X;
      Y;
      Z;
      T;
      constructor(X, Y, Z, T) {
        this.X = acoord("x", X);
        this.Y = acoord("y", Y);
        this.Z = acoord("z", Z, true);
        this.T = acoord("t", T);
        Object.freeze(this);
      }
      static CURVE() {
        return CURVE;
      }
      /**
       * Create one extended Edwards point from affine coordinates.
       * Does NOT validate that the point is on-curve or torsion-free.
       * Use `.assertValidity()` on adversarial inputs.
       */
      static fromAffine(p) {
        if (p instanceof Point)
          throw new Error("extended point not allowed");
        const { x, y } = p || {};
        acoord("x", x);
        acoord("y", y);
        return new Point(x, y, Fp2.ONE, Fp2.mul(x, y));
      }
      // Uses algo from RFC8032 5.1.3.
      static fromBytes(bytes, zip215 = false) {
        const len = Fp2.BYTES;
        const { a, d } = CURVE;
        bytes = copyBytes(abytes2(bytes, len, "point"));
        abool2(zip215, "zip215");
        const normed = copyBytes(bytes);
        const lastByte = bytes[len - 1];
        normed[len - 1] = lastByte & ~128;
        const y = bytesToNumberLE(normed);
        const max = zip215 ? MASK : Fp2.ORDER;
        aInRange("point.y", y, _0n4, max);
        const y2 = Fp2.sqr(y);
        const u = Fp2.sub(y2, Fp2.ONE);
        const v = Fp2.sub(Fp2.mulN(d, y2), a);
        let { isValid, value: x } = uvRatio2(u, v);
        if (!isValid)
          throw new RangeError("bad point: invalid y coordinate");
        const isXOdd = isOdd(x);
        const isLastByteOdd = (lastByte & 128) !== 0;
        if (!zip215 && Fp2.is0(x) && isLastByteOdd)
          throw new RangeError("bad point: x=0 and x_0=1");
        if (isLastByteOdd !== isXOdd)
          x = Fp2.neg(x);
        return Point.fromAffine({ x, y: zip215 ? Fp2.create(y) : y });
      }
      static fromHex(hex2, zip215 = false) {
        return Point.fromBytes(hexToBytes2(hex2), zip215);
      }
      get x() {
        return this.toAffine().x;
      }
      get y() {
        return this.toAffine().y;
      }
      precompute(windowSize = 6, isLazy = true) {
        abool2(isLazy, "isLazy");
        wnaf.setWindowSize(this, windowSize);
        if (!isLazy)
          this.multiply(_2n2);
        return this;
      }
      // Useful in fromAffine() - not for fromBytes(), which always created valid points.
      assertValidity() {
        const p = this;
        const { a, d } = CURVE;
        if (p.is0())
          throw new RangeError("bad point: ZERO");
        const { X, Y, Z, T } = p;
        const X2 = Fp2.sqr(X);
        const Y2 = Fp2.sqr(Y);
        const Z2 = Fp2.sqr(Z);
        const Z4 = Fp2.sqr(Z2);
        const aX2 = Fp2.mul(X2, a);
        const left = Fp2.mul(Fp2.add(aX2, Y2), Z2);
        const right = Fp2.add(Z4, Fp2.mul(d, Fp2.mul(X2, Y2)));
        if (!Fp2.eql(left, right))
          throw new RangeError("bad point: equation left != right (1)");
        const XY = Fp2.mul(X, Y);
        const ZT = Fp2.mul(Z, T);
        if (!Fp2.eql(XY, ZT))
          throw new RangeError("bad point: equation left != right (2)");
      }
      // Compare one point to another.
      equals(other) {
        aedpoint(other);
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const { X: X2, Y: Y2, Z: Z2 } = other;
        const X1Z2 = Fp2.mul(X1, Z2);
        const X2Z1 = Fp2.mul(X2, Z1);
        const Y1Z2 = Fp2.mul(Y1, Z2);
        const Y2Z1 = Fp2.mul(Y2, Z1);
        return Fp2.eql(X1Z2, X2Z1) && Fp2.eql(Y1Z2, Y2Z1);
      }
      is0() {
        return this.equals(Point.ZERO);
      }
      negate() {
        return new Point(Fp2.neg(this.X), this.Y, this.Z, Fp2.neg(this.T));
      }
      // Fast algo for doubling Extended Point.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#doubling-dbl-2008-hwcd
      // Cost: 4M + 4S + 1*a + 6add + 1*2.
      double() {
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const A = Fp2.sqr(X1);
        const B = Fp2.sqr(Y1);
        const C = Fp2.mul(Fp2.sqr(Z1), _2n2);
        const D = mulA(A);
        const x1y1 = Fp2.addN(X1, Y1);
        const E = Fp2.sub(Fp2.subN(Fp2.sqr(x1y1), A), B);
        const G = Fp2.addN(D, B);
        const F2 = Fp2.subN(G, C);
        const H = Fp2.subN(D, B);
        const X3 = Fp2.mul(E, F2);
        const Y3 = Fp2.mul(G, H);
        const T3 = Fp2.mul(E, H);
        const Z3 = Fp2.mul(F2, G);
        return new Point(X3, Y3, Z3, T3);
      }
      // Fast algo for adding 2 Extended Points.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#addition-add-2008-hwcd
      // Cost: 9M + 1*a + 1*d + 7add.
      add(other) {
        aedpoint(other);
        const { d } = CURVE;
        const { X: X1, Y: Y1, Z: Z1, T: T1 } = this;
        const { X: X2, Y: Y2, Z: Z2, T: T2 } = other;
        const A = Fp2.mul(X1, X2);
        const B = Fp2.mul(Y1, Y2);
        const C = Fp2.mul(Fp2.mulN(T1, d), T2);
        const D = Fp2.mul(Z1, Z2);
        const E = Fp2.sub(Fp2.subN(Fp2.mulN(Fp2.addN(X1, Y1), Fp2.addN(X2, Y2)), A), B);
        const F2 = Fp2.subN(D, C);
        const G = Fp2.addN(D, C);
        const H = Fp2.sub(B, mulA(A));
        const X3 = Fp2.mul(E, F2);
        const Y3 = Fp2.mul(G, H);
        const T3 = Fp2.mul(E, H);
        const Z3 = Fp2.mul(F2, G);
        return new Point(X3, Y3, Z3, T3);
      }
      subtract(other) {
        aedpoint(other);
        return this.add(other.negate());
      }
      // Constant-time multiplication.
      multiply(scalar) {
        if (!Fn.isValidNot0(scalar))
          throw new RangeError("invalid scalar: expected 1 <= sc < curve.n");
        const { p, f } = wnaf.mulSecret(this, scalar, cofactor, normalize);
        return normalize([p, f])[0];
      }
      // Non-constant-time multiplication. Uses double-and-add algorithm.
      // It's faster, but should only be used when you don't care about
      // an exposed private key e.g. sig verification.
      // Keeps the same subgroup-scalar contract: 0 is allowed for public-scalar callers, but
      // n and larger values are rejected instead of being reduced mod n to the identity point.
      multiplyUnsafe(scalar) {
        if (!Fn.isValid(scalar))
          throw new RangeError("invalid scalar: expected 0 <= sc < curve.n");
        if (scalar === _0n4)
          return Point.ZERO;
        if (this.is0() || scalar === _1n4)
          return this;
        return wnaf.mulUnsafe(this, scalar, normalize);
      }
      // Checks if point is of small order.
      // If you add something to small order point, you will have "dirty"
      // point with torsion component.
      // Clears cofactor and checks if the result is 0.
      isSmallOrder() {
        return this.clearCofactor().is0();
      }
      // Multiplies point by curve order and checks if the result is 0.
      // Returns `false` is the point is dirty.
      isTorsionFree() {
        return wnaf.mulUnsafe(this, CURVE.n).is0();
      }
      // Converts Extended point to default (x, y) coordinates.
      // Can accept precomputed Z^-1 - for example, from invertBatch.
      toAffine(invertedZ) {
        const p = this;
        let iz = invertedZ;
        if (iz != null && typeof iz !== "bigint")
          throw new TypeError('"invertedZ" expected bigint, got type=' + typeof iz);
        const { X, Y, Z } = p;
        const is0 = p.is0();
        if (iz == null)
          iz = is0 ? Fp2.create(_8n2) : Fp2.inv(Z);
        const x = Fp2.mul(X, iz);
        const y = Fp2.mul(Y, iz);
        const zz = Fp2.mul(Z, iz);
        if (is0)
          return { x: Fp2.ZERO, y: Fp2.ONE };
        if (!Fp2.eql(zz, Fp2.ONE))
          throw new Error("invZ was invalid");
        return { x, y };
      }
      clearCofactor() {
        if (cofactor === _1n4)
          return this;
        if (cofactor === _2n2)
          return this.double();
        if (cofactor === _4n3)
          return this.double().double();
        if (cofactor === _8n2)
          return this.double().double().double();
        return this.multiplyUnsafe(cofactor);
      }
      toBytes() {
        const { x, y } = this.toAffine();
        const bytes = Fp2.toBytes(y);
        bytes[bytes.length - 1] |= isOdd(x) ? 128 : 0;
        return bytes;
      }
      toHex() {
        return bytesToHex2(this.toBytes());
      }
      toString() {
        return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
      }
    }
    const normalize = (points) => normalizeZ(Point, points);
    const wnaf = new ScalarMultiplier(Point, randomBytes5);
    if (wnaf.bits >= 6)
      Point.BASE.precompute(6);
    Object.freeze(Point.prototype);
    Object.freeze(Point);
    return Point;
  }
  function eddsa(Point, cHash, eddsaOpts = {}) {
    validatePointCons(Point);
    if (typeof cHash !== "function")
      throw new Error('"hash" function param is required');
    const hash = cHash;
    const opts = eddsaOpts;
    validateObject(opts, {}, {
      adjustScalarBytes: "function",
      randomBytes: "function",
      domain: "function",
      prehash: "function",
      zip215: "boolean",
      mapToCurve: "function",
      toMontgomery: "function",
      toMontgomerySecret: "function"
    });
    const prehash = _getOwnOption(opts, "prehash");
    const { BASE, Fp: Fp2, Fn } = Point;
    if (!Fn.isLE)
      throw new RangeError("eddsa: Fn must be little-endian");
    const outputLen = hash.outputLen;
    const expectedLen = 2 * Fp2.BYTES;
    if (outputLen !== void 0) {
      asafenumber(outputLen, "hash.outputLen");
      if (outputLen !== expectedLen)
        throw new Error(`hash.outputLen must be ${expectedLen}, got ${outputLen}`);
    }
    const randomBytes5 = _getOwnOption(opts, "randomBytes") ?? randomBytes2;
    const toMontgomery2 = _getOwnOption(opts, "toMontgomery");
    const toMontgomerySecret2 = _getOwnOption(opts, "toMontgomerySecret");
    const adjustScalarBytesOpt = _getOwnOption(opts, "adjustScalarBytes");
    const adjustScalarBytes2 = adjustScalarBytesOpt === void 0 ? (bytes) => bytes : adjustScalarBytesOpt;
    const domainOpt = _getOwnOption(opts, "domain");
    const domain = domainOpt === void 0 ? (data, ctx, phflag) => {
      abool2(phflag, "phflag");
      if (ctx.length || phflag)
        throw new Error("Contexts/pre-hash are not supported");
      return data;
    } : domainOpt;
    function modN_LE(hash2) {
      return Fn.create(bytesToNumberLE(hash2));
    }
    function getPrivateScalar(key) {
      const len = lengths.secretKey;
      abytes2(key, lengths.secretKey, "secretKey");
      const hashed = abytes2(hash(key), 2 * len, "hashedSecretKey");
      const head = adjustScalarBytes2(hashed.slice(0, len));
      const prefix = hashed.slice(len, 2 * len);
      const scalar = modN_LE(head);
      return { head, prefix, scalar };
    }
    function getExtendedPublicKey(secretKey) {
      const { head, prefix, scalar } = getPrivateScalar(secretKey);
      const point = BASE.multiply(scalar);
      const pointBytes = point.toBytes();
      return { head, prefix, scalar, point, pointBytes };
    }
    function getPublicKey(secretKey) {
      return getExtendedPublicKey(secretKey).pointBytes;
    }
    function hashDomainToScalar(context = Uint8Array.of(), ...msgs) {
      const msg = concatBytes2(...msgs);
      return modN_LE(hash(domain(msg, abytes2(context, void 0, "context"), !!prehash)));
    }
    function sign(msg, secretKey, options = {}) {
      validateObject(options, {}, {}, "options");
      msg = copyBytes(abytes2(msg, void 0, "message"));
      let context = _getOwnOption(options, "context");
      if (context !== void 0)
        context = copyBytes(abytes2(context, void 0, "context"));
      if (prehash)
        msg = prehash(msg);
      const { prefix, scalar, pointBytes } = getExtendedPublicKey(secretKey);
      const r = hashDomainToScalar(context, prefix, msg);
      const R = BASE.multiply(r).toBytes();
      const k = hashDomainToScalar(context, R, pointBytes, msg);
      const s = Fn.create(r + k * scalar);
      if (!Fn.isValid(s))
        throw new Error("sign failed: invalid s");
      const rs = concatBytes2(R, Fn.toBytes(s));
      return abytes2(rs, lengths.signature, "result");
    }
    const verifyOpts = {
      zip215: _getOwnOption(opts, "zip215")
    };
    function verify(sig, msg, publicKey, options = verifyOpts) {
      validateObject(options);
      const context = _getOwnOption(options, "context");
      const zip215Option = _getOwnOption(options, "zip215");
      const zip215 = zip215Option === void 0 ? !!verifyOpts.zip215 : zip215Option;
      const len = lengths.signature;
      sig = copyBytes(abytes2(sig, len, "signature"));
      msg = abytes2(msg, void 0, "message");
      publicKey = copyBytes(abytes2(publicKey, lengths.publicKey, "publicKey"));
      if (zip215 !== void 0)
        abool2(zip215, "zip215");
      domain(Uint8Array.of(), context === void 0 ? Uint8Array.of() : abytes2(context, void 0, "context"), !!prehash);
      if (prehash)
        msg = prehash(msg);
      const mid = len / 2;
      const r = sig.subarray(0, mid);
      const s = bytesToNumberLE(sig.subarray(mid, len));
      let A, R, SB;
      try {
        A = Point.fromBytes(publicKey, zip215);
        R = Point.fromBytes(r, zip215);
        SB = BASE.multiplyUnsafe(s);
      } catch (error) {
        return false;
      }
      if (!zip215 && A.isSmallOrder())
        return false;
      const k = hashDomainToScalar(context, r, publicKey, msg);
      const RkA = R.add(A.multiplyUnsafe(k));
      return RkA.subtract(SB).clearCofactor().is0();
    }
    const _size = Fp2.BYTES;
    const lengths = {
      secretKey: _size,
      publicKey: _size,
      signature: 2 * _size,
      seed: _size
    };
    function randomSecretKey(seed) {
      seed = seed === void 0 ? randomBytes5(lengths.seed) : seed;
      return abytes2(seed, lengths.seed, "seed");
    }
    function isValidSecretKey(key) {
      return isBytes2(key) && key.length === lengths.secretKey;
    }
    function isValidPublicKey(key, zip215) {
      if (zip215 !== void 0)
        abool2(zip215, "zip215");
      try {
        return !!Point.fromBytes(key, zip215 === void 0 ? verifyOpts.zip215 : zip215);
      } catch (error) {
        return false;
      }
    }
    const utils = {
      getExtendedPublicKey,
      randomSecretKey,
      isValidSecretKey,
      isValidPublicKey,
      /** Converts an Edwards public key to a companion Montgomery public key. */
      toMontgomery(publicKey) {
        if (toMontgomery2 === void 0)
          throw new Error("Montgomery conversion is not supported for this curve");
        return toMontgomery2(Point.fromBytes(publicKey));
      },
      toMontgomerySecret(secretKey) {
        if (toMontgomerySecret2 === void 0)
          throw new Error("Montgomery conversion is not supported for this curve");
        return toMontgomerySecret2(secretKey);
      }
    };
    Object.freeze(lengths);
    Object.freeze(utils);
    return Object.freeze({
      keygen: createKeygen(randomSecretKey, getPublicKey),
      getPublicKey,
      sign,
      verify,
      utils,
      Point,
      lengths
    });
  }

  // core/node_modules/@noble/curves/abstract/montgomery.js
  var _0n5 = /* @__PURE__ */ BigInt(0);
  var _1n5 = /* @__PURE__ */ BigInt(1);
  var _2n3 = /* @__PURE__ */ BigInt(2);
  function cmask(P2, swap) {
    return P2 + swap - (swap >> _1n5 << _1n5);
  }
  function cswap(P2) {
    const offset = BigInt(6) * P2;
    return (mask, x_2, x_3) => {
      const sum = x_2 + x_3;
      const d = offset + x_3 - x_2;
      const a = (d * mask + x_2) % P2;
      return { x_2: a, x_3: sum - a };
    };
  }
  function validateOpts(curve) {
    validateObject(curve, {
      P: "bigint",
      type: "string",
      adjustScalarBytes: "function",
      powPminus2: "function"
    }, {
      randomBytes: "function",
      scalarMultBase: "function"
    });
    const c = curve;
    return Object.freeze({
      ...c,
      P: c.P,
      type: c.type,
      adjustScalarBytes: c.adjustScalarBytes,
      powPminus2: c.powPminus2,
      randomBytes: _getOwnOption(c, "randomBytes"),
      scalarMultBase: _getOwnOption(c, "scalarMultBase")
    });
  }
  function montgomery(curveDef) {
    const CURVE = validateOpts(curveDef);
    const { P: P2, type, adjustScalarBytes: adjustScalarBytes2, powPminus2, randomBytes: rand } = CURVE;
    const mulBaseHook = CURVE.scalarMultBase;
    const is25519 = type === "x25519";
    if (!is25519 && type !== "x448")
      throw new Error("invalid type");
    const randomBytes_ = rand === void 0 ? randomBytes2 : rand;
    const montgomeryBits = is25519 ? 255 : 448;
    const swap = cswap(P2);
    const fieldLen = is25519 ? 32 : 56;
    const Gu = is25519 ? BigInt(9) : BigInt(5);
    const a24 = is25519 ? BigInt(121665) : BigInt(39081);
    const minScalar = is25519 ? _2n3 ** BigInt(254) : _2n3 ** BigInt(447);
    const maxAdded = is25519 ? BigInt(8) * (_2n3 ** BigInt(251) - _1n5) : BigInt(4) * (_2n3 ** BigInt(445) - _1n5);
    const maxScalar = minScalar + maxAdded + _1n5;
    const modP = (n) => mod(n, P2);
    const GuBytes = encodeU(Gu);
    function encodeU(u) {
      return numberToBytesLE(modP(u), fieldLen);
    }
    function decodeU(u) {
      const _u = copyBytes(abytes2(u, fieldLen, "uCoordinate"));
      if (is25519)
        _u[31] &= 127;
      return modP(bytesToNumberLE(_u));
    }
    function decodeScalar(scalar) {
      return bytesToNumberLE(adjustScalarBytes2(copyBytes(abytes2(scalar, fieldLen, "scalar"))));
    }
    const lowOrderU = new Set(is25519 ? [
      _0n5,
      _1n5,
      P2 - _1n5,
      BigInt("325606250916557431795983626356110631294008115727848805560023387167927233504"),
      BigInt("39382357235489614581723060781553021112529911719440698176882885853963445705823")
    ] : [_0n5, _1n5, P2 - _1n5]);
    function scalarMult(scalar, u) {
      const pointU = decodeU(u);
      if (lowOrderU.has(pointU))
        throw new Error("invalid private or public key received");
      const pu = montgomeryLadder(pointU, decodeScalar(scalar));
      if (pu === _0n5)
        throw new Error("invalid private or public key received");
      return encodeU(pu);
    }
    function scalarMultBase(scalar) {
      if (mulBaseHook === void 0)
        return scalarMult(scalar, GuBytes);
      const k = decodeScalar(scalar);
      aInRange("scalar", k, minScalar, maxScalar);
      const pu = modP(mulBaseHook(k));
      if (pu === _0n5)
        throw new Error("invalid private or public key received");
      return encodeU(pu);
    }
    const getPublicKey = scalarMultBase;
    const getSharedSecret = scalarMult;
    function montgomeryLadder(u, scalar) {
      aInRange("u", u, _0n5, P2);
      aInRange("scalar", scalar, minScalar, maxScalar);
      const k = scalar;
      const x_1 = P2 + u;
      let x_2 = _1n5;
      let z_2 = _0n5;
      let x_3 = u;
      let z_3 = _1n5;
      const kx = k ^ k >> _1n5;
      for (let t = BigInt(montgomeryBits - 1); t >= _0n5; t--) {
        const mask2 = cmask(P2, kx >> t);
        ({ x_2, x_3 } = swap(mask2, x_2, x_3));
        ({ x_2: z_2, x_3: z_3 } = swap(mask2, z_2, z_3));
        const A = x_2 + z_2;
        const AA = modP(A * A);
        const B = x_2 - z_2;
        const BB = modP(B * B);
        const E = AA - BB;
        const C = x_3 + z_3;
        const D = x_3 - z_3;
        const DA = modP(D * A);
        const CB = modP(C * B);
        const dacb = DA + CB;
        const da_cb = DA - CB;
        x_3 = modP(dacb * dacb);
        z_3 = modP(x_1 * modP(da_cb * da_cb));
        x_2 = modP(AA * BB);
        z_2 = modP(E * (AA + modP(a24 * E)));
      }
      const mask = cmask(P2, k);
      ({ x_2, x_3 } = swap(mask, x_2, x_3));
      ({ x_2: z_2, x_3: z_3 } = swap(mask, z_2, z_3));
      const z2 = powPminus2(z_2);
      return modP(x_2 * z2);
    }
    const lengths = {
      secretKey: fieldLen,
      publicKey: fieldLen,
      seed: fieldLen
    };
    const randomSecretKey = (seed) => {
      seed = seed === void 0 ? randomBytes_(fieldLen) : seed;
      abytes2(seed, lengths.seed, "seed");
      return seed;
    };
    const utils = { randomSecretKey };
    Object.freeze(lengths);
    Object.freeze(utils);
    return Object.freeze({
      keygen: createKeygen(randomSecretKey, getPublicKey),
      getSharedSecret,
      getPublicKey,
      scalarMult,
      scalarMultBase,
      utils,
      GuBytes: GuBytes.slice(),
      lengths
    });
  }

  // core/node_modules/@noble/curves/ed25519.js
  var _0n6 = /* @__PURE__ */ BigInt(0);
  var _1n6 = /* @__PURE__ */ BigInt(1);
  var _2n4 = /* @__PURE__ */ BigInt(2);
  var _3n2 = /* @__PURE__ */ BigInt(3);
  var _5n2 = /* @__PURE__ */ BigInt(5);
  var _8n3 = /* @__PURE__ */ BigInt(8);
  var ed25519_CURVE_p = /* @__PURE__ */ BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffed");
  var ed25519_CURVE = /* @__PURE__ */ (() => ({
    p: ed25519_CURVE_p,
    n: BigInt("0x1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed"),
    h: _8n3,
    a: BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffec"),
    d: BigInt("0x52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3"),
    Gx: BigInt("0x216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a"),
    Gy: BigInt("0x6666666666666666666666666666666666666666666666666666666666666658")
  }))();
  function ed25519_pow_2_252_3(x) {
    const _10n = BigInt(10), _20n = BigInt(20), _40n = BigInt(40), _80n = BigInt(80);
    const P2 = ed25519_CURVE_p;
    const x2 = x * x % P2;
    const b2 = x2 * x % P2;
    const b4 = pow2(b2, _2n4, P2) * b2 % P2;
    const b5 = pow2(b4, _1n6, P2) * x % P2;
    const b10 = pow2(b5, _5n2, P2) * b5 % P2;
    const b20 = pow2(b10, _10n, P2) * b10 % P2;
    const b40 = pow2(b20, _20n, P2) * b20 % P2;
    const b80 = pow2(b40, _40n, P2) * b40 % P2;
    const b160 = pow2(b80, _80n, P2) * b80 % P2;
    const b240 = pow2(b160, _80n, P2) * b80 % P2;
    const b250 = pow2(b240, _10n, P2) * b10 % P2;
    const pow_p_5_8 = pow2(b250, _2n4, P2) * x % P2;
    return { pow_p_5_8, b2 };
  }
  function adjustScalarBytes(bytes) {
    bytes[0] &= 248;
    bytes[31] &= 127;
    bytes[31] |= 64;
    return bytes;
  }
  var ED25519_SQRT_M1 = /* @__PURE__ */ BigInt("19681161376707505956807079304988542015446066515923890162744021073123829784752");
  function uvRatio(u, v) {
    const P2 = ed25519_CURVE_p;
    const v3 = mod(v * v * v, P2);
    const v7 = mod(v3 * v3 * v, P2);
    const pow3 = ed25519_pow_2_252_3(u * v7).pow_p_5_8;
    let x = mod(u * v3 * pow3, P2);
    const vx2 = mod(v * x * x, P2);
    const root1 = x;
    const root2 = mod(x * ED25519_SQRT_M1, P2);
    const useRoot1 = vx2 === u;
    const useRoot2 = vx2 === mod(-u, P2);
    const noRoot = vx2 === mod(-u * ED25519_SQRT_M1, P2);
    if (useRoot1)
      x = root1;
    if (useRoot2 || noRoot)
      x = root2;
    if (isNegativeLE(x, P2))
      x = mod(-x, P2);
    return { isValid: useRoot1 || useRoot2, value: x };
  }
  var ed25519_Point = /* @__PURE__ */ edwards(ed25519_CURVE, { uvRatio });
  var Fp = /* @__PURE__ */ (() => ed25519_Point.Fp)();
  function toMontgomery(point) {
    const { y } = point;
    return Fp.toBytes(Fp.div(_1n6 + y, _1n6 - y));
  }
  function toMontgomerySecret(secretKey) {
    const size = ed25519_Point.Fp.BYTES;
    abytes(secretKey, size);
    return adjustScalarBytes(sha512(secretKey.subarray(0, size))).slice(0, size);
  }
  function ed(opts) {
    return eddsa(ed25519_Point, sha512, Object.assign({ adjustScalarBytes, toMontgomery, toMontgomerySecret, zip215: true }, opts));
  }
  var ed25519 = /* @__PURE__ */ ed({});
  var x25519 = /* @__PURE__ */ (() => {
    const P2 = ed25519_CURVE_p;
    const powPminus2 = (x) => {
      const { pow_p_5_8, b2 } = ed25519_pow_2_252_3(x);
      return mod(pow2(pow_p_5_8, _3n2, P2) * b2, P2);
    };
    return montgomery({
      P: P2,
      type: "x25519",
      powPminus2,
      adjustScalarBytes,
      // ~3x faster fixed-base: [k]B on the birationally-equivalent Edwards curve using cached
      // base tables, mapped back via u = (1+y)/(1-y) = (Z+Y)/(Z-Y) with one Fermat inversion.
      // Same construction as libsodium's crypto_scalarmult_curve25519_base.
      scalarMultBase: (k) => {
        const kn = mod(k, ed25519_Point.Fn.ORDER);
        if (kn === _0n6)
          return _0n6;
        const p = ed25519_Point.BASE.multiply(kn);
        return mod((p.Z + p.Y) * powPminus2(mod(p.Z - p.Y, P2)), P2);
      }
    });
  })();

  // core/node_modules/@noble/hashes/hmac.js
  var _HMAC = class {
    oHash;
    iHash;
    blockLen;
    outputLen;
    canXOF = false;
    finished = false;
    destroyed = false;
    constructor(hash, key) {
      ahash(hash);
      abytes(key, void 0, "key");
      this.iHash = hash.create();
      if (typeof this.iHash.update !== "function")
        throw new Error("expected Hash instance");
      this.blockLen = this.iHash.blockLen;
      this.outputLen = this.iHash.outputLen;
      const blockLen = this.blockLen;
      const pad = new Uint8Array(blockLen);
      let hashedKey;
      let oHash;
      try {
        if (key.length > blockLen) {
          const keyHash = hash.create();
          try {
            hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
            keyHash.update(key).digestInto(hashedKey);
          } finally {
            keyHash.destroy();
          }
        }
        pad.set(hashedKey ?? key);
        for (let i = 0; i < pad.length; i++)
          pad[i] ^= 54;
        this.iHash.update(pad);
        this.oHash = oHash = hash.create();
        for (let i = 0; i < pad.length; i++)
          pad[i] ^= 54 ^ 92;
        oHash.update(pad);
      } catch (error) {
        this.iHash.destroy();
        oHash?.destroy();
        throw error;
      } finally {
        clean(pad);
        if (hashedKey)
          clean(hashedKey);
      }
    }
    update(buf) {
      aexists(this);
      this.iHash.update(buf);
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const buf = out.subarray(0, this.outputLen);
      this.iHash.digestInto(buf);
      this.oHash.update(buf);
      this.oHash.digestInto(buf);
      this.destroy();
    }
    digest() {
      aexists(this);
      return _digestOutput(this);
    }
    _cloneInto(to) {
      const existing = to;
      to ||= Object.create(Object.getPrototypeOf(this), {});
      const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
      to = to;
      to.finished = finished;
      to.destroyed = destroyed;
      to.blockLen = blockLen;
      to.outputLen = outputLen;
      to.canXOF = canXOF;
      to.oHash = oHash._cloneInto(existing?.oHash);
      to.iHash = iHash._cloneInto(existing?.iHash);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
    destroy() {
      this.destroyed = true;
      this.oHash.destroy();
      this.iHash.destroy();
    }
  };
  var hmac = /* @__PURE__ */ (() => {
    const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
    hmac_.create = (hash, key) => new _HMAC(hash, key);
    return hmac_;
  })();

  // core/node_modules/@noble/hashes/hkdf.js
  var HKDF_COUNTER = /* @__PURE__ */ Uint8Array.of(0);
  var EMPTY_BUFFER = /* @__PURE__ */ Uint8Array.of();
  function expand(hash, prk, info, length = 32, _recycled) {
    ahash(hash);
    anumber(length, "length");
    abytes(prk, void 0, "prk");
    const olen = hash.outputLen;
    if (prk.length < olen)
      throw new Error('"prk" must be at least HashLen octets');
    if (length > 255 * olen)
      throw new Error("Length must be <= 255*HashLen");
    const blocks = Math.ceil(length / olen);
    if (info === void 0)
      info = EMPTY_BUFFER;
    else
      abytes(info, void 0, "info");
    if (!blocks) {
      if (_recycled)
        clean(prk);
      return new Uint8Array();
    }
    const okm = _recycled && blocks === 1 ? prk : new Uint8Array(blocks * olen);
    const { iHash, oHash } = hmac.create(hash, prk);
    const T = _recycled ? prk : new Uint8Array(olen);
    const worker = blocks > 1 ? _recycled?.iHash || hash.create() : void 0;
    for (let counter = 0; counter < blocks - 1; counter++) {
      HKDF_COUNTER[0] = counter + 1;
      const iWork = iHash._cloneInto(worker);
      if (counter)
        iWork.update(T);
      iWork.update(info).update(HKDF_COUNTER).digestInto(T);
      oHash._cloneInto(worker).update(T).digestInto(T);
      okm.set(T, olen * counter);
    }
    HKDF_COUNTER[0] = blocks;
    if (blocks > 1)
      iHash.update(T);
    iHash.update(info).update(HKDF_COUNTER).digestInto(T);
    oHash.update(T).digestInto(T);
    okm.set(T, olen * (blocks - 1));
    iHash.destroy();
    oHash.destroy();
    worker?.destroy();
    if (T !== okm)
      clean(T);
    clean(HKDF_COUNTER);
    if (length === okm.length)
      return okm;
    const res = okm.slice(0, length);
    clean(okm);
    return res;
  }
  var hkdf = (hash, ikm, salt, info, length) => {
    ahash(hash);
    anumber(length, "length");
    if (salt === void 0)
      salt = new Uint8Array(hash.outputLen);
    const HMAC = hmac.create(hash, salt).update(ikm);
    return expand(hash, HMAC.digest(), info, length, HMAC);
  };

  // core/node_modules/@noble/hashes/sha3.js
  var SHA3_IOTA = /* @__PURE__ */ (() => {
    const t = new Int32Array(48);
    for (let round = 0, R = 1; round < 24; round++) {
      for (let j = 0; j < 7; j++) {
        R = (R << 1 ^ (R >> 7) * 113) & 255;
        if (R & 2) {
          if (j === 0)
            t[round] ^= 1;
          else
            t[round + 24] ^= 1 << (1 << j - 1) - 1;
        }
      }
    }
    return t;
  })();
  var SHA3_SCRATCH = /* @__PURE__ */ new Int32Array(50);
  var rotl = (x, s) => x << s | x >>> 32 - s;
  function keccakP1600BI(s, rounds) {
    const t = SHA3_SCRATCH;
    let v;
    let c0, c1, c2, c3, c4;
    let c5, c6, c7, c8, c9;
    let d0, d1, d2, d3, d4;
    let d5, d6, d7, d8, d9;
    let e0, e1, e2, e3, e4;
    c0 = s[0] ^ s[10] ^ s[20] ^ s[30] ^ s[40];
    c1 = s[1] ^ s[11] ^ s[21] ^ s[31] ^ s[41];
    c2 = s[2] ^ s[12] ^ s[22] ^ s[32] ^ s[42];
    c3 = s[3] ^ s[13] ^ s[23] ^ s[33] ^ s[43];
    c4 = s[4] ^ s[14] ^ s[24] ^ s[34] ^ s[44];
    c5 = s[5] ^ s[15] ^ s[25] ^ s[35] ^ s[45];
    c6 = s[6] ^ s[16] ^ s[26] ^ s[36] ^ s[46];
    c7 = s[7] ^ s[17] ^ s[27] ^ s[37] ^ s[47];
    c8 = s[8] ^ s[18] ^ s[28] ^ s[38] ^ s[48];
    c9 = s[9] ^ s[19] ^ s[29] ^ s[39] ^ s[49];
    const start2 = 24 - rounds;
    for (let round = start2 & ~1; round < 24; round++) {
      if (round < start2)
        t.set(s);
      else {
        const a = s, b = t;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
      round++;
      {
        const a = t, b = s;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
    }
  }
  function unshuffle32(x) {
    let t = (x ^ x >>> 1) & 572662306;
    x ^= t ^ t << 1;
    t = (x ^ x >>> 2) & 202116108;
    x ^= t ^ t << 2;
    t = (x ^ x >>> 4) & 15728880;
    x ^= t ^ t << 4;
    t = (x ^ x >>> 8) & 65280;
    return x ^ t ^ t << 8;
  }
  function shuffle32(x) {
    let t = (x ^ x >>> 8) & 65280;
    x ^= t ^ t << 8;
    t = (x ^ x >>> 4) & 15728880;
    x ^= t ^ t << 4;
    t = (x ^ x >>> 2) & 202116108;
    x ^= t ^ t << 2;
    t = (x ^ x >>> 1) & 572662306;
    return x ^ t ^ t << 1;
  }
  function toBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const lo = unshuffle32(s[i]);
      const hi = unshuffle32(s[i + 1]);
      s[i] = lo & 65535 | hi << 16;
      s[i + 1] = lo >>> 16 | hi & 4294901760;
    }
  }
  function fromBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const ev = s[i];
      const od = s[i + 1];
      s[i] = shuffle32(ev & 65535 | od << 16);
      s[i + 1] = shuffle32(ev >>> 16 | od & 4294901760);
    }
  }
  function flipLC(s) {
    s[2] = ~s[2];
    s[3] = ~s[3];
    s[14] = ~s[14];
    s[15] = ~s[15];
    s[16] = ~s[16];
    s[17] = ~s[17];
    s[28] = ~s[28];
    s[29] = ~s[29];
    s[34] = ~s[34];
    s[35] = ~s[35];
    s[44] = ~s[44];
    s[45] = ~s[45];
  }
  function wipeScratch() {
    for (let i = 0; i < 50; i++)
      SHA3_SCRATCH[i] = 0;
  }
  function keccakP1600(s, rounds) {
    toBI(s, 50);
    flipLC(s);
    keccakP1600BI(s, rounds);
    flipLC(s);
    fromBI(s, 50);
    wipeScratch();
  }
  function absorbBlocksBI(s, data, offset, blocks, rateWords, rounds) {
    toBI(s, 50);
    flipLC(s);
    for (let b = 0; b < blocks; b++, offset += rateWords) {
      for (let i = 0; i < rateWords; i += 2) {
        const lo = unshuffle32(data[offset + i]);
        const hi = unshuffle32(data[offset + i + 1]);
        s[i] ^= lo & 65535 | hi << 16;
        s[i + 1] ^= lo >>> 16 | hi & 4294901760;
      }
      keccakP1600BI(s, rounds);
    }
    flipLC(s);
    fromBI(s, 50);
    wipeScratch();
  }
  var setBytes = Uint8Array.prototype.set;
  var checkRounds = (rounds) => {
    anumber(rounds, "rounds");
    if (rounds < 1 || rounds > 24)
      throw new Error('"rounds" expected integer 1..24');
  };
  function keccakP(s, rounds = 24) {
    if (!(s instanceof Uint32Array))
      throw new TypeError('"s" expected Uint32Array(50), got type=' + typeof s);
    if (s.length !== 50)
      throw new RangeError('"s" expected Uint32Array(50), got length=' + s.length);
    checkRounds(rounds);
    keccakP1600(_i32(s), rounds);
  }
  var Keccak = class _Keccak {
    state;
    pos = 0;
    posOut = 0;
    finished = false;
    state32;
    // Int32Array view of `stateI32Src` (normally `state32`) that the permutation runs on.
    stateI32;
    stateI32Src;
    destroyed = false;
    blockLen;
    suffix;
    outputLen;
    canXOF;
    enableXOF = false;
    rounds;
    // NOTE: we accept arguments in bytes instead of bits here.
    constructor(blockLen, suffix, outputLen, enableXOF = false, rounds = 24) {
      anumber(blockLen, "blockLen");
      anumber(suffix, "suffix");
      anumber(rounds, "rounds");
      abool(enableXOF, "enableXOF");
      this.blockLen = blockLen;
      this.suffix = suffix;
      this.outputLen = outputLen;
      this.enableXOF = enableXOF;
      this.canXOF = enableXOF;
      this.rounds = rounds;
      anumber(outputLen, "outputLen");
      if (!(0 < blockLen && blockLen < 200))
        throw new Error('"blockLen" must be 1..199');
      const buffer = new ArrayBuffer(200);
      this.state = new Uint8Array(buffer);
      this.state32 = this.stateI32Src = new Uint32Array(buffer);
      this.stateI32 = new Int32Array(buffer);
    }
    clone() {
      return this._cloneInto();
    }
    keccak() {
      const { state32, rounds } = this;
      if (this.stateI32Src !== state32) {
        this.stateI32 = _i32(state32);
        this.stateI32Src = state32;
      }
      checkRounds(rounds);
      swap32IfBE(state32);
      keccakP1600(this.stateI32, rounds);
      swap32IfBE(state32);
      this.posOut = 0;
      this.pos = 0;
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { blockLen, state, state32 } = this;
      const len = data.length;
      const canUseI32 = blockLen % 4 === 0 && data.byteOffset % 4 === 0;
      const blockLen32 = blockLen >>> 2;
      const dataI32 = canUseI32 && len >= blockLen ? _i32(data) : void 0;
      const canBatchBI = isLE && blockLen % 8 === 0 && this.keccak === _Keccak.prototype.keccak;
      for (let pos = 0; pos < len; ) {
        if (dataI32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
          if (this.stateI32Src !== state32) {
            this.stateI32 = _i32(state32);
            this.stateI32Src = state32;
          }
          const stateI32 = this.stateI32;
          const blocks = Math.floor((len - pos) / blockLen);
          if (canBatchBI && blocks >= 2) {
            checkRounds(this.rounds);
            absorbBlocksBI(stateI32, dataI32, pos / 4, blocks, blockLen32, this.rounds);
            pos += blocks * blockLen;
            this.posOut = 0;
            continue;
          }
          for (let i = 0, o = pos / 4; i < blockLen32; i++)
            stateI32[i] ^= dataI32[o + i];
          pos += blockLen;
          this.pos = blockLen;
          this.keccak();
          continue;
        }
        const take = Math.min(blockLen - this.pos, len - pos);
        for (let i = 0; i < take; i++)
          state[this.pos++] ^= data[pos++];
        if (this.pos === blockLen)
          this.keccak();
      }
      return this;
    }
    finish() {
      if (this.finished)
        return;
      this.finished = true;
      const { state, suffix, pos, blockLen } = this;
      state[pos] ^= suffix;
      if ((suffix & 128) !== 0 && pos === blockLen - 1)
        this.keccak();
      state[blockLen - 1] ^= 128;
      this.keccak();
    }
    writeInto(out, length) {
      aexists(this, false);
      abytes(out);
      this.finish();
      const bufferOut = this.state;
      const { blockLen } = this;
      for (let pos = 0, len = length ?? out.length; pos < len; ) {
        if (this.posOut >= blockLen)
          this.keccak();
        const take = Math.min(blockLen - this.posOut, len - pos);
        setBytes.call(out, bufferOut.subarray(this.posOut, this.posOut + take), pos);
        this.posOut += take;
        pos += take;
      }
      return out;
    }
    xofInto(out) {
      if (!this.enableXOF)
        throw new Error("XOF is not enabled");
      return this.writeInto(out);
    }
    xof(bytes) {
      return this.xofInto(new Uint8Array(_checkOutputLength(bytes, "bytes")));
    }
    digestInto(out) {
      aoutput(out, this);
      if (this.finished)
        throw new Error("digest() was already called");
      this.writeInto(out, this.outputLen);
      this.destroy();
    }
    digest() {
      aexists(this);
      return _digestOutput(this);
    }
    destroy() {
      this.destroyed = true;
      this.state.fill(0);
    }
    _cloneInto(to) {
      const { blockLen, suffix, outputLen, rounds, enableXOF } = this;
      to ||= new _Keccak(blockLen, suffix, outputLen, enableXOF, rounds);
      to.blockLen = blockLen;
      to.state32.set(this.state32);
      to.pos = this.pos;
      to.posOut = this.posOut;
      to.finished = this.finished;
      to.rounds = rounds;
      to.suffix = suffix;
      to.outputLen = outputLen;
      to.enableXOF = enableXOF;
      to.canXOF = this.canXOF;
      to.destroyed = this.destroyed;
      return to;
    }
  };
  function keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32) {
    for (let i = 0; i < len; i++)
      state[i] = input[i];
    state[len] ^= suffix;
    const inWords = (len >>> 3) + 1 << 1;
    const lastInTail = len >= blockLen - 8;
    if (lastInTail)
      state[blockLen - 1] ^= 128;
    swap32IfBE(state32);
    toBI(stateI32, inWords);
    if (!lastInTail)
      stateI32[(blockLen >>> 2) - 1] = -2147483648;
    flipLC(stateI32);
    keccakP1600BI(stateI32, 24);
    flipLC(stateI32);
    fromBI(stateI32, outputLen + 7 >>> 3 << 1);
    swap32IfBE(state32);
    wipeScratch();
    const out = new Uint8Array(outputLen);
    for (let i = 0; i < outputLen; i++)
      out[i] = state[i];
    return out;
  }
  var KeccakFixed = class _KeccakFixed {
    state;
    pos = 0;
    posOut = 0;
    finished = false;
    state32;
    stateI32;
    destroyed = false;
    blockLen;
    suffix;
    outputLen;
    canXOF = false;
    constructor(blockLen, suffix, outputLen) {
      this.blockLen = blockLen;
      this.suffix = suffix;
      this.outputLen = outputLen;
      const buffer = new ArrayBuffer(200);
      this.state = new Uint8Array(buffer);
      this.state32 = new Uint32Array(buffer);
      this.stateI32 = new Int32Array(buffer);
    }
    clone() {
      return this._cloneInto();
    }
    keccak() {
      const { state32 } = this;
      swap32IfBE(state32);
      keccakP1600(this.stateI32, 24);
      swap32IfBE(state32);
      this.posOut = 0;
      this.pos = 0;
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { blockLen, state, stateI32 } = this;
      const len = data.length;
      const blockLen32 = blockLen >>> 2;
      const dataI32 = data.byteOffset % 4 === 0 && len >= blockLen ? _i32(data) : void 0;
      for (let pos = 0; pos < len; ) {
        if (dataI32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
          const blocks = Math.floor((len - pos) / blockLen);
          if (isLE && blocks >= 2) {
            absorbBlocksBI(stateI32, dataI32, pos / 4, blocks, blockLen32, 24);
            pos += blocks * blockLen;
            this.posOut = 0;
            continue;
          }
          for (let i = 0, o = pos / 4; i < blockLen32; i++)
            stateI32[i] ^= dataI32[o + i];
          pos += blockLen;
          this.keccak();
          continue;
        }
        const take = Math.min(blockLen - this.pos, len - pos);
        for (let i = 0; i < take; i++)
          state[this.pos++] ^= data[pos++];
        if (this.pos === blockLen)
          this.keccak();
      }
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { state, suffix, pos, blockLen, outputLen } = this;
      state[pos] ^= suffix;
      state[blockLen - 1] ^= 128;
      this.keccak();
      for (let i = 0; i < outputLen; i++)
        out[i] = state[i];
      this.destroy();
    }
    digest() {
      aexists(this);
      const out = new Uint8Array(this.outputLen);
      this.digestInto(out);
      return out;
    }
    destroy() {
      this.destroyed = true;
      this.state.fill(0);
    }
    _cloneInto(to) {
      const { blockLen, suffix, outputLen } = this;
      to ||= new _KeccakFixed(blockLen, suffix, outputLen);
      to.blockLen = blockLen;
      to.state32.set(this.state32);
      to.pos = this.pos;
      to.posOut = this.posOut;
      to.finished = this.finished;
      to.suffix = suffix;
      to.outputLen = outputLen;
      to.destroyed = this.destroyed;
      return to;
    }
  };
  var genKeccak = (suffix, blockLen, outputLen, info) => {
    const stateful = _createHasher(() => new KeccakFixed(blockLen, suffix, outputLen), info);
    const buf = new ArrayBuffer(200);
    const sharedState = new Uint8Array(buf);
    const sharedState32 = new Uint32Array(buf);
    const sharedStateI32 = new Int32Array(buf);
    let busy = false;
    const hashOneShot = (input, len) => {
      const shared = !busy;
      const b = shared ? buf : new ArrayBuffer(200);
      const state = shared ? sharedState : new Uint8Array(b);
      const state32 = shared ? sharedState32 : new Uint32Array(b);
      const stateI32 = shared ? sharedStateI32 : new Int32Array(b);
      if (shared)
        busy = true;
      try {
        return keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32);
      } finally {
        for (let i = 0; i < 50; i++)
          stateI32[i] = 0;
        if (shared)
          busy = false;
      }
    };
    return _wrapShortHash(stateful, blockLen - 1, hashOneShot);
  };
  var sha3_256 = /* @__PURE__ */ genKeccak(
    6,
    136,
    32,
    /* @__PURE__ */ oidNist(8)
  );
  var genShake = (suffix, blockLen, outputLen, info = {}) => _createXOFHasher((opts = {}) => {
    opts = checkOpts({}, opts, "opts", ["dkLen"]);
    return new Keccak(blockLen, suffix, opts.dkLen === void 0 ? outputLen : opts.dkLen, true);
  }, info);
  var shake256 = /* @__PURE__ */ genShake(31, 136, 32, /* @__PURE__ */ oidNist(12));

  // core/node_modules/@noble/post-quantum/utils.js
  var abytesDoc = abytes;
  var randomBytes3 = randomBytes;
  function equalBytes(a, b) {
    a = abytes(a);
    b = abytes(b);
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function copyBytes2(bytes) {
    return new Uint8Array(abytes(bytes));
  }

  // core/node_modules/@noble/post-quantum/ml-kem.js
  var N = 256;
  var Q = 3329;
  var Q_HALF = 1664;
  var F = 3303;
  var ROOT_OF_UNITY = 17;
  var QINV = -3327;
  var F_MONT = 512;
  var PARAMS = /* @__PURE__ */ (() => Object.freeze({
    512: Object.freeze({ N, Q, K: 2, ETA1: 3, ETA2: 2, du: 10, dv: 4, RBGstrength: 128 }),
    768: Object.freeze({ N, Q, K: 3, ETA1: 2, ETA2: 2, du: 10, dv: 4, RBGstrength: 192 }),
    1024: Object.freeze({ N, Q, K: 4, ETA1: 2, ETA2: 2, du: 11, dv: 5, RBGstrength: 256 })
  }))();
  var NTT_TABLES = /* @__PURE__ */ (() => {
    const cmodQ = (x) => {
      const r = (x % Q + Q) % Q;
      return r > Q_HALF ? r - Q : r;
    };
    const pows = new Uint16Array(128);
    let p = 1;
    for (let i = 0; i < 128; i++) {
      pows[i] = p;
      p = p * ROOT_OF_UNITY % Q;
    }
    const zetasMont = new Int16Array(128);
    let z1 = 0;
    for (let i = 0; i < 128; i++) {
      let brv = 0;
      for (let b = 0, x = i; b < 7; b++, x >>= 1)
        brv = brv << 1 | x & 1;
      const z = pows[brv];
      if (i === 1)
        z1 = z;
      zetasMont[i] = cmodQ(z * 65536);
    }
    const gammasMont = new Int16Array(128);
    for (let i = 0; i < 128; i++) {
      const zm = zetasMont[64 + (i >> 1)];
      gammasMont[i] = i & 1 ? -zm : zm;
    }
    const z1fMont = cmodQ(z1 * F * 65536);
    return { zetasMont, gammasMont, z1fMont };
  })();
  function nttForward(a, off) {
    const { zetasMont } = NTT_TABLES;
    let k = 0;
    for (let len = 128; len >= 8; len >>= 2) {
      const half = len >> 1, step = len << 1;
      for (let start2 = 0; start2 < N; start2 += step) {
        const z0 = zetasMont[++k], k1 = k << 1;
        const z1 = zetasMont[k1], z2 = zetasMont[k1 + 1];
        for (let j = off + start2, end = off + start2 + half; j < end; j++) {
          const j1 = j + half, j2 = j + len, j3 = j2 + half;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const p2 = Math.imul(x2, z0);
          const t2 = p2 - Math.imul(Math.imul(p2, QINV) << 16 >> 16, Q) >> 16;
          const p3 = Math.imul(x3, z0);
          const t3 = p3 - Math.imul(Math.imul(p3, QINV) << 16 >> 16, Q) >> 16;
          const y0 = x0 + t2 | 0, y2 = x0 - t2 | 0, y1 = x1 + t3 | 0, y3 = x1 - t3 | 0;
          const q1 = Math.imul(y1, z1);
          const u1 = q1 - Math.imul(Math.imul(q1, QINV) << 16 >> 16, Q) >> 16;
          const q3 = Math.imul(y3, z2);
          const u3 = q3 - Math.imul(Math.imul(q3, QINV) << 16 >> 16, Q) >> 16;
          a[j] = y0 + u1 | 0;
          a[j1] = y0 - u1 | 0;
          a[j2] = y2 + u3 | 0;
          a[j3] = y2 - u3 | 0;
        }
      }
      k += N / len;
    }
    for (let start2 = 0; start2 < N; start2 += 4) {
      const z = zetasMont[++k], j = off + start2;
      const x0 = a[j], x2 = a[j + 2], p0 = Math.imul(x2, z);
      const t0 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q) >> 16;
      a[j] = x0 + t0 | 0;
      a[j + 2] = x0 - t0 | 0;
      const x1 = a[j + 1], x3 = a[j + 3], p1 = Math.imul(x3, z);
      const t1 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q) >> 16;
      a[j + 1] = x1 + t1 | 0;
      a[j + 3] = x1 - t1 | 0;
    }
  }
  function nttInverse(a, off) {
    const { zetasMont, z1fMont } = NTT_TABLES;
    let k = 127;
    for (let start2 = 0; start2 < N; start2 += 4) {
      const z = zetasMont[k--], j = off + start2;
      const x0 = a[j], x2 = a[j + 2], d0 = x2 - x0 | 0, p0 = Math.imul(d0, z);
      a[j] = x0 + x2 | 0;
      a[j + 2] = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q) >> 16;
      const x1 = a[j + 1], x3 = a[j + 3], d1 = x3 - x1 | 0, p1 = Math.imul(d1, z);
      a[j + 1] = x1 + x3 | 0;
      a[j + 3] = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q) >> 16;
    }
    for (let len = 4; len <= 16; len <<= 2) {
      const dbl = len << 1, step = len << 2;
      for (let start2 = 0, kp = 128 / len - 1; start2 < N; start2 += step, kp--) {
        const kR = kp << 1, kL = kR + 1;
        const zL2 = zetasMont[kL], zR2 = zetasMont[kR], zP = zetasMont[kp];
        for (let j = off + start2, end = off + start2 + len; j < end; j++) {
          const j1 = j + len, j2 = j + dbl, j3 = j2 + len;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0, p0 = Math.imul(d0, zL2);
          const y1 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q) >> 16;
          const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0, p1 = Math.imul(d1, zR2);
          const y3 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q) >> 16;
          a[j] = y0 + y2 | 0;
          const d2 = y2 - y0 | 0, p2 = Math.imul(d2, zP);
          a[j2] = p2 - Math.imul(Math.imul(p2, QINV) << 16 >> 16, Q) >> 16;
          a[j1] = y1 + y3 | 0;
          const d3 = y3 - y1 | 0, p3 = Math.imul(d3, zP);
          a[j3] = p3 - Math.imul(Math.imul(p3, QINV) << 16 >> 16, Q) >> 16;
        }
      }
    }
    const zL = zetasMont[3], zR = zetasMont[2];
    for (let j = off, end = off + 64; j < end; j++) {
      const j1 = j + 64, j2 = j + 128, j3 = j + 192;
      const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
      const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0, p0 = Math.imul(d0, zL);
      const y1 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q) >> 16;
      const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0, p1 = Math.imul(d1, zR);
      const y3 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q) >> 16;
      const s0 = y0 + y2 | 0, pS0 = Math.imul(s0, F_MONT);
      a[j] = pS0 - Math.imul(Math.imul(pS0, QINV) << 16 >> 16, Q) >> 16;
      const d2 = y2 - y0 | 0, pD2 = Math.imul(d2, z1fMont);
      a[j2] = pD2 - Math.imul(Math.imul(pD2, QINV) << 16 >> 16, Q) >> 16;
      const s1 = y1 + y3 | 0, pS1 = Math.imul(s1, F_MONT);
      a[j1] = pS1 - Math.imul(Math.imul(pS1, QINV) << 16 >> 16, Q) >> 16;
      const d3 = y3 - y1 | 0, pD3 = Math.imul(d3, z1fMont);
      a[j3] = pD3 - Math.imul(Math.imul(pD3, QINV) << 16 >> 16, Q) >> 16;
    }
  }
  function pack12(out, outOff, p, pOff) {
    for (let i = 0; i < 128; i++) {
      const j = pOff + (i << 1), o = outOff + i * 3;
      const t0 = p[j], t1 = p[j + 1];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 4;
      out[o + 2] = t1 >> 4;
    }
  }
  function unpack12(out, outOff, src, srcOff) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const d0 = (b0 | (b1 & 15) << 8) - Q, d1 = (b1 >> 4 | b2 << 4) - Q;
      out[j] = d0 + (d0 >> 31 & Q);
      out[j + 1] = d1 + (d1 >> 31 & Q);
    }
  }
  function unpack12Checked(out, outOff, src, srcOff, fn) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const t0 = b0 | (b1 & 15) << 8, t1 = b1 >> 4 | b2 << 4;
      if (t0 >= Q || t1 >= Q)
        throw new Error(`ML-KEM.${fn}: wrong publicKey modulus`);
      out[j] = t0;
      out[j + 1] = t1;
    }
  }
  function compressPack1(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i;
      const t0 = (p[j] - 833 ^ p[j] - 2497) >>> 31, t1 = (p[j + 1] - 833 ^ p[j + 1] - 2497) >>> 31, t2 = (p[j + 2] - 833 ^ p[j + 2] - 2497) >>> 31, t3 = (p[j + 3] - 833 ^ p[j + 3] - 2497) >>> 31, t4 = (p[j + 4] - 833 ^ p[j + 4] - 2497) >>> 31, t5 = (p[j + 5] - 833 ^ p[j + 5] - 2497) >>> 31, t6 = (p[j + 6] - 833 ^ p[j + 6] - 2497) >>> 31, t7 = (p[j + 7] - 833 ^ p[j + 7] - 2497) >>> 31;
      out[o] = t0 | t1 << 1 | t2 << 2 | t3 << 3 | t4 << 4 | t5 << 5 | t6 << 6 | t7 << 7;
    }
  }
  function unpackDecompress1(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i;
      const b0 = src[o];
      out[j] = -(b0 & 1) & 1665;
      out[j + 1] = -(b0 >> 1 & 1) & 1665;
      out[j + 2] = -(b0 >> 2 & 1) & 1665;
      out[j + 3] = -(b0 >> 3 & 1) & 1665;
      out[j + 4] = -(b0 >> 4 & 1) & 1665;
      out[j + 5] = -(b0 >> 5 & 1) & 1665;
      out[j + 6] = -(b0 >> 6 & 1) & 1665;
      out[j + 7] = -(b0 >> 7) & 1665;
    }
  }
  function compressPack5(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 5;
      const t0 = Math.imul(p[j], 2520) + 131068 >>> 18 & 31, t1 = Math.imul(p[j + 1], 2520) + 131068 >>> 18 & 31, t2 = Math.imul(p[j + 2], 2520) + 131068 >>> 18 & 31, t3 = Math.imul(p[j + 3], 2520) + 131068 >>> 18 & 31, t4 = Math.imul(p[j + 4], 2520) + 131068 >>> 18 & 31, t5 = Math.imul(p[j + 5], 2520) + 131068 >>> 18 & 31, t6 = Math.imul(p[j + 6], 2520) + 131068 >>> 18 & 31, t7 = Math.imul(p[j + 7], 2520) + 131068 >>> 18 & 31;
      out[o] = t0 | t1 << 5;
      out[o + 1] = t1 >> 3 | t2 << 2 | t3 << 7;
      out[o + 2] = t3 >> 1 | t4 << 4;
      out[o + 3] = t4 >> 4 | t5 << 1 | t6 << 6;
      out[o + 4] = t6 >> 2 | t7 << 3;
    }
  }
  function unpackDecompress5(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = Math.imul(b0 & 31, Q) + 16 >>> 5;
      out[j + 1] = Math.imul(b0 >> 5 | (b1 & 3) << 3, Q) + 16 >>> 5;
      out[j + 2] = Math.imul(b1 >> 2 & 31, Q) + 16 >>> 5;
      out[j + 3] = Math.imul(b1 >> 7 | (b2 & 15) << 1, Q) + 16 >>> 5;
      out[j + 4] = Math.imul(b2 >> 4 | (b3 & 1) << 4, Q) + 16 >>> 5;
      out[j + 5] = Math.imul(b3 >> 1 & 31, Q) + 16 >>> 5;
      out[j + 6] = Math.imul(b3 >> 6 | (b4 & 7) << 2, Q) + 16 >>> 5;
      out[j + 7] = Math.imul(b4 >> 3, Q) + 16 >>> 5;
    }
  }
  function compress11(x) {
    const u = (x << 11) + 1664, q = Math.imul(u >> 8, 20158) >> 18;
    return q + (3328 - (u - Math.imul(q, Q)) >>> 31) & 2047;
  }
  function compressPack11(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 11;
      const t0 = compress11(p[j]), t1 = compress11(p[j + 1]), t2 = compress11(p[j + 2]), t3 = compress11(p[j + 3]), t4 = compress11(p[j + 4]), t5 = compress11(p[j + 5]), t6 = compress11(p[j + 6]), t7 = compress11(p[j + 7]);
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 3;
      out[o + 2] = t1 >> 5 | t2 << 6;
      out[o + 3] = t2 >> 2;
      out[o + 4] = t2 >> 10 | t3 << 1;
      out[o + 5] = t3 >> 7 | t4 << 4;
      out[o + 6] = t4 >> 4 | t5 << 7;
      out[o + 7] = t5 >> 1;
      out[o + 8] = t5 >> 9 | t6 << 2;
      out[o + 9] = t6 >> 6 | t7 << 5;
      out[o + 10] = t7 >> 3;
    }
  }
  function unpackDecompress11(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i * 11;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4], b5 = src[o + 5], b6 = src[o + 6], b7 = src[o + 7], b8 = src[o + 8], b9 = src[o + 9], b10 = src[o + 10];
      out[j] = Math.imul(b0 | (b1 & 7) << 8, Q) + 1024 >>> 11;
      out[j + 1] = Math.imul(b1 >> 3 | (b2 & 63) << 5, Q) + 1024 >>> 11;
      out[j + 2] = Math.imul(b2 >> 6 | b3 << 2 | (b4 & 1) << 10, Q) + 1024 >>> 11;
      out[j + 3] = Math.imul(b4 >> 1 | (b5 & 15) << 7, Q) + 1024 >>> 11;
      out[j + 4] = Math.imul(b5 >> 4 | (b6 & 127) << 4, Q) + 1024 >>> 11;
      out[j + 5] = Math.imul(b6 >> 7 | b7 << 1 | (b8 & 3) << 9, Q) + 1024 >>> 11;
      out[j + 6] = Math.imul(b8 >> 2 | (b9 & 31) << 6, Q) + 1024 >>> 11;
      out[j + 7] = Math.imul(b9 >> 5 | b10 << 3, Q) + 1024 >>> 11;
    }
  }
  function barrettCanon(v) {
    const q = Math.imul(v, 20159) + 33554432 >> 26;
    const r = v - Math.imul(q, Q) | 0;
    return r + (r >> 31 & Q) | 0;
  }
  function barrettLarge(v) {
    const q1 = Math.imul(v >> 14, 20159) + 2048 >> 12;
    const r1 = v - Math.imul(q1, Q) | 0;
    const q2 = Math.imul(r1, 20159) + 33554432 >> 26;
    return r1 - Math.imul(q2, Q) | 0;
  }
  function canonModQ(v) {
    const r = barrettLarge(v);
    return r + (r >> 31 & Q) | 0;
  }
  function baseMulAccum(acc, a, aOff, b, bOff) {
    const { gammasMont } = NTT_TABLES;
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      const a0 = a[aOff + i2];
      const a1 = a[aOff + i2 + 1];
      const b0 = b[bOff + i2];
      const b1 = b[bOff + i2 + 1];
      const p1 = Math.imul(a1, b1);
      const t1 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q) >> 16;
      acc[i2] = acc[i2] + Math.imul(a0, b0) + Math.imul(t1, gammasMont[i]) | 0;
      acc[i2 + 1] = acc[i2 + 1] + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
    }
  }
  function precomputeBaseMulG(vec, outG, K) {
    const { gammasMont } = NTT_TABLES;
    for (let j = 0; j < K; j++) {
      const vOff = j * N;
      const gOff = j * 128;
      for (let i = 0; i < 128; i++) {
        const p = Math.imul(vec[vOff + (i << 1) + 1], gammasMont[i]);
        outG[gOff + i] = p - Math.imul(Math.imul(p, QINV) << 16 >> 16, Q) >> 16;
      }
    }
  }
  function baseMulAccumG(acc, a, b, bOff, bG, bGOff) {
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      const a0 = a[i2];
      const a1 = a[i2 + 1];
      const b0 = b[bOff + i2];
      const b1 = b[bOff + i2 + 1];
      acc[i2] = acc[i2] + Math.imul(a0, b0) + Math.imul(a1, bG[bGOff + i]) | 0;
      acc[i2 + 1] = acc[i2 + 1] + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
    }
  }
  function baseMulDotG(out, a, aBase, b, bG, K) {
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      let c0 = 0;
      let c1 = 0;
      for (let j = 0; j < K; j++) {
        const aj = aBase + j * N + i2;
        const bj = j * N + i2;
        const a0 = a[aj];
        const a1 = a[aj + 1];
        const b0 = b[bj];
        const b1 = b[bj + 1];
        c0 = c0 + Math.imul(a0, b0) + Math.imul(a1, bG[j * 128 + i]) | 0;
        c1 = c1 + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
      }
      out[i2] = barrettLarge(c0);
      out[i2 + 1] = barrettLarge(c1);
    }
  }
  function reducePolyForINTT(acc) {
    for (let i = 0; i < N; i++)
      acc[i] = barrettLarge(acc[i]);
  }
  function newSponge() {
    const b = new Uint8Array(200);
    return { b, w: new Uint32Array(b.buffer) };
  }
  function permute(s) {
    swap32IfBE(s.w);
    keccakP(s.w);
    swap32IfBE(s.w);
  }
  function hashG33(s, seed, k, out) {
    const { b } = s;
    b.fill(0);
    b.set(seed, 0);
    b[32] = k;
    b[33] = 6;
    b[71] = 128;
    permute(s);
    out.set(b.subarray(0, 64));
  }
  function hashG64(s, m, h, out) {
    const { b } = s;
    b.fill(0);
    b.set(m, 0);
    b.set(h, 32);
    b[64] = 6;
    b[71] = 128;
    permute(s);
    out.set(b.subarray(0, 64));
  }
  function sampleNTT(s, out, off, rho, x, y) {
    const { b } = s;
    b.fill(0);
    b.set(rho, 0);
    b[32] = x;
    b[33] = y;
    b[34] = 31;
    b[167] = 128;
    let j = 0;
    while (j < N) {
      permute(s);
      let i = 0;
      for (; i < 168 && j < N - 1; i += 3) {
        const b0 = b[i];
        const b1 = b[i + 1];
        const b2 = b[i + 2];
        const d1 = b0 | (b1 & 15) << 8;
        const d2 = b1 >> 4 | b2 << 4;
        out[off + j] = d1;
        j += d1 - Q >>> 31;
        out[off + j] = d2;
        j += d2 - Q >>> 31;
      }
      for (; i < 168 && j < N; i += 3) {
        const b0 = b[i];
        const b1 = b[i + 1];
        const b2 = b[i + 2];
        const d1 = b0 | (b1 & 15) << 8;
        if (d1 < Q) {
          out[off + j++] = d1;
          break;
        }
        const d2 = b1 >> 4 | b2 << 4;
        if (d2 < Q)
          out[off + j++] = d2;
      }
    }
  }
  function cbd2(out, off, buf) {
    for (let i = 0; i < 32; i++) {
      const o = i << 2, j = off + (i << 3);
      const t = buf[o] | buf[o + 1] << 8 | buf[o + 2] << 16 | buf[o + 3] << 24;
      const d = (t & 1431655765) + (t >>> 1 & 1431655765);
      out[j] = (d & 3) - (d >>> 2 & 3);
      out[j + 1] = (d >>> 4 & 3) - (d >>> 6 & 3);
      out[j + 2] = (d >>> 8 & 3) - (d >>> 10 & 3);
      out[j + 3] = (d >>> 12 & 3) - (d >>> 14 & 3);
      out[j + 4] = (d >>> 16 & 3) - (d >>> 18 & 3);
      out[j + 5] = (d >>> 20 & 3) - (d >>> 22 & 3);
      out[j + 6] = (d >>> 24 & 3) - (d >>> 26 & 3);
      out[j + 7] = (d >>> 28 & 3) - (d >>> 30 & 3);
    }
  }
  function sampleCBD2(s, out, off, seed, nonce) {
    const { b } = s;
    b.fill(0);
    b.set(seed, 0);
    b[32] = nonce;
    b[33] = 31;
    b[135] = 128;
    permute(s);
    cbd2(out, off, b);
  }
  function selectKey(cipherText, cipherText2, Khat, Kbar) {
    let diff = 0;
    for (let i = 0; i < cipherText.length; i++)
      diff |= cipherText[i] ^ cipherText2[i];
    const mask = diff - 1 >> 31 & 255;
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++)
      out[i] = Kbar[i] ^ mask & (Khat[i] ^ Kbar[i]);
    return out;
  }
  function createKyber(params, coders) {
    const { K, ETA1, du, dv } = params;
    const { cPackU, uDecompU, cPackV, uDecompV, cbd1 } = coders;
    const dkPkeLen = 384 * K;
    const pkLen = dkPkeLen + 32;
    const skLen = 2 * dkPkeLen + 96;
    const duBytes = 32 * du;
    const dvBytes = 32 * dv;
    const ctLen = K * duBytes + dvBytes;
    const msgLen = 32;
    const seedLen = 64;
    const encryptCore = (tHat, A, rho, msg, seed, sponge) => {
      const rHat = new Int32Array(K * N);
      const rHatG = new Int32Array(K * 128);
      const tmp = new Int32Array(N);
      const polyE = new Int32Array(N);
      const polyA = A === null ? new Int32Array(N) : null;
      const buf192 = ETA1 === 3 ? new Uint8Array(192) : void 0;
      try {
        for (let i = 0; i < K; i++) {
          cbd1(sponge, rHat, i * N, seed, i, buf192);
          nttForward(rHat, i * N);
        }
        precomputeBaseMulG(rHat, rHatG, K);
        const cipherText = new Uint8Array(ctLen);
        for (let i = 0; i < K; i++) {
          if (A !== null) {
            baseMulDotG(tmp, A, i * K * N, rHat, rHatG, K);
          } else {
            tmp.fill(0);
            for (let j = 0; j < K; j++) {
              sampleNTT(sponge, polyA, 0, rho, i, j);
              baseMulAccumG(tmp, polyA, rHat, j * N, rHatG, j * 128);
            }
            reducePolyForINTT(tmp);
          }
          nttInverse(tmp, 0);
          sampleCBD2(sponge, polyE, 0, seed, K + i);
          for (let m = 0; m < N; m++)
            tmp[m] = barrettCanon(tmp[m] + polyE[m] | 0);
          cPackU(cipherText, i * duBytes, tmp);
        }
        baseMulDotG(tmp, tHat, 0, rHat, rHatG, K);
        nttInverse(tmp, 0);
        sampleCBD2(sponge, polyE, 0, seed, 2 * K);
        for (let m = 0; m < N; m++)
          tmp[m] = tmp[m] + polyE[m] | 0;
        unpackDecompress1(polyE, msg, 0);
        for (let m = 0; m < N; m++)
          tmp[m] = barrettCanon(tmp[m] + polyE[m] | 0);
        cPackV(cipherText, K * duBytes, tmp);
        return cipherText;
      } finally {
        rHat.fill(0);
        rHatG.fill(0);
        tmp.fill(0);
        polyE.fill(0);
        if (polyA !== null)
          polyA.fill(0);
        if (buf192 !== void 0)
          buf192.fill(0);
      }
    };
    const decryptCore = (cipherText, privateKey) => {
      const tmp = new Int32Array(N);
      const polyU = new Int32Array(N);
      const polyS = new Int32Array(N);
      try {
        for (let i = 0; i < K; i++) {
          uDecompU(polyU, cipherText, i * duBytes);
          nttForward(polyU, 0);
          unpack12(polyS, 0, privateKey, i * 384);
          baseMulAccum(tmp, polyS, 0, polyU, 0);
        }
        reducePolyForINTT(tmp);
        nttInverse(tmp, 0);
        uDecompV(polyU, cipherText, K * duBytes);
        for (let m = 0; m < N; m++)
          polyU[m] = barrettCanon(polyU[m] - tmp[m] | 0);
        const msg = new Uint8Array(msgLen);
        compressPack1(msg, 0, polyU);
        return msg;
      } finally {
        tmp.fill(0);
        polyU.fill(0);
        polyS.fill(0);
      }
    };
    const kemLengths = Object.freeze({
      secretKey: skLen,
      publicKey: pkLen,
      cipherText: ctLen,
      seed: seedLen,
      msg: msgLen,
      msgRand: msgLen
    });
    return Object.freeze({
      info: Object.freeze({ type: "ml-kem" }),
      lengths: kemLengths,
      keygen: (seed) => {
        const ownSeed = seed === void 0;
        const s = ownSeed ? randomBytes3(seedLen) : seed;
        const sponge = newSponge();
        const seedHash = new Uint8Array(64);
        const sHat = new Int32Array(K * N);
        const sHatG = new Int32Array(K * 128);
        const polyE = new Int32Array(N);
        const polyA = new Int32Array(N);
        const acc = new Int32Array(N);
        const buf192 = ETA1 === 3 ? new Uint8Array(192) : void 0;
        let publicKeyHash;
        try {
          abytesDoc(s, seedLen, "seed");
          hashG33(sponge, s.subarray(0, 32), K, seedHash);
          const rho = seedHash.subarray(0, 32);
          const sigma = seedHash.subarray(32, 64);
          const publicKey = new Uint8Array(pkLen);
          const secretKey = new Uint8Array(skLen);
          for (let i = 0; i < K; i++) {
            cbd1(sponge, sHat, i * N, sigma, i, buf192);
            nttForward(sHat, i * N);
            const base = i * N;
            for (let m = 0; m < N; m++)
              sHat[base + m] = barrettCanon(sHat[base + m]);
            pack12(secretKey, i * 384, sHat, base);
          }
          precomputeBaseMulG(sHat, sHatG, K);
          for (let i = 0; i < K; i++) {
            cbd1(sponge, polyE, 0, sigma, K + i, buf192);
            nttForward(polyE, 0);
            acc.fill(0);
            for (let j = 0; j < K; j++) {
              sampleNTT(sponge, polyA, 0, rho, j, i);
              baseMulAccumG(acc, polyA, sHat, j * N, sHatG, j * 128);
            }
            for (let m = 0; m < N; m++)
              acc[m] = canonModQ(acc[m] + polyE[m] | 0);
            pack12(publicKey, i * 384, acc, 0);
          }
          publicKey.set(rho, dkPkeLen);
          publicKeyHash = sha3_256(publicKey);
          secretKey.set(publicKey, dkPkeLen);
          secretKey.set(publicKeyHash, dkPkeLen + pkLen);
          secretKey.set(s.subarray(32, 64), skLen - 32);
          return { publicKey, secretKey };
        } finally {
          sponge.b.fill(0);
          seedHash.fill(0);
          sHat.fill(0);
          sHatG.fill(0);
          polyE.fill(0);
          polyA.fill(0);
          acc.fill(0);
          if (buf192 !== void 0)
            buf192.fill(0);
          if (publicKeyHash !== void 0)
            publicKeyHash.fill(0);
          if (ownSeed)
            s.fill(0);
        }
      },
      getPublicKey: (secretKey) => {
        abytesDoc(secretKey, skLen, "secretKey");
        return Uint8Array.from(secretKey.subarray(dkPkeLen, dkPkeLen + pkLen));
      },
      encapsulate: (publicKey, msg) => {
        const ownMsg = msg === void 0;
        const m = ownMsg ? randomBytes3(msgLen) : msg;
        const sponge = newSponge();
        const kr = new Uint8Array(64);
        const tHat = new Int32Array(K * N);
        try {
          publicKey = copyBytes2(abytesDoc(publicKey, pkLen, "publicKey"));
          abytesDoc(m, msgLen, "message");
          for (let i = 0; i < K; i++)
            unpack12Checked(tHat, i * N, publicKey, i * 384, "encapsulate");
          hashG64(sponge, m, sha3_256(publicKey), kr);
          const cipherText = encryptCore(tHat, null, publicKey.subarray(dkPkeLen), m, kr.subarray(32, 64), sponge);
          return {
            cipherText,
            sharedSecret: copyBytes2(kr.subarray(0, 32))
          };
        } finally {
          sponge.b.fill(0);
          kr.fill(0);
          tHat.fill(0);
          if (ownMsg)
            m.fill(0);
        }
      },
      decapsulate: (cipherText, secretKey) => {
        abytesDoc(secretKey, skLen, "secretKey");
        cipherText = copyBytes2(abytesDoc(cipherText, ctLen, "cipherText"));
        const ek = secretKey.subarray(dkPkeLen, dkPkeLen + pkLen);
        const storedHash = secretKey.subarray(dkPkeLen + pkLen, skLen - 32);
        if (!equalBytes(sha3_256(ek), storedHash))
          throw new Error("invalid secretKey: hash check failed");
        const z = secretKey.subarray(skLen - 32, skLen);
        const sponge = newSponge();
        const kr = new Uint8Array(64);
        const tHat = new Int32Array(K * N);
        let msg;
        let cipherText2;
        let Kbar;
        try {
          msg = decryptCore(cipherText, secretKey);
          hashG64(sponge, msg, storedHash, kr);
          for (let i = 0; i < K; i++)
            unpack12(tHat, i * N, ek, i * 384);
          cipherText2 = encryptCore(tHat, null, ek.subarray(dkPkeLen), msg, kr.subarray(32, 64), sponge);
          Kbar = shake256.create({ dkLen: 32 }).update(z).update(cipherText).digest();
          return selectKey(cipherText, cipherText2, kr.subarray(0, 32), Kbar);
        } finally {
          sponge.b.fill(0);
          kr.fill(0);
          tHat.fill(0);
          if (msg !== void 0)
            msg.fill(0);
          if (cipherText2 !== void 0)
            cipherText2.fill(0);
          if (Kbar !== void 0)
            Kbar.fill(0);
        }
      },
      /**
       * Experimental prototype: pre-expand a public key so repeated encapsulate/decapsulate
       * against the same key skip re-validation, H(ek), t̂ decoding and the K² SampleNTT
       * XOF expansions of Â. Only public data is cached; see {@link KEMPrepared}.
       */
      prepare: (publicKey) => {
        abytesDoc(publicKey, pkLen, "publicKey");
        const ek = copyBytes2(publicKey);
        const tHat = new Int32Array(K * N);
        for (let i = 0; i < K; i++)
          unpack12Checked(tHat, i * N, ek, i * 384, "prepare");
        const publicKeyHash = sha3_256(ek);
        const A = new Int32Array(K * K * N);
        const rho = ek.subarray(dkPkeLen);
        const prepSponge = newSponge();
        try {
          for (let i = 0; i < K; i++)
            for (let j = 0; j < K; j++)
              sampleNTT(prepSponge, A, (i * K + j) * N, rho, i, j);
        } finally {
          prepSponge.b.fill(0);
        }
        let cleaned = false;
        return Object.freeze({
          publicKey: ek,
          encapsulate: (msg) => {
            if (cleaned)
              throw new Error("ML-KEM.encapsulate: prepared key used after clean()");
            const ownMsg = msg === void 0;
            const m = ownMsg ? randomBytes3(msgLen) : msg;
            const sponge = newSponge();
            const kr = new Uint8Array(64);
            try {
              abytesDoc(m, msgLen, "message");
              hashG64(sponge, m, publicKeyHash, kr);
              const cipherText = encryptCore(tHat, A, null, m, kr.subarray(32, 64), sponge);
              return {
                cipherText,
                sharedSecret: copyBytes2(kr.subarray(0, 32))
              };
            } finally {
              sponge.b.fill(0);
              kr.fill(0);
              if (ownMsg)
                m.fill(0);
            }
          },
          decapsulate: (cipherText, secretKey) => {
            if (cleaned)
              throw new Error("ML-KEM.decapsulate: prepared key used after clean()");
            abytesDoc(secretKey, skLen, "secretKey");
            cipherText = copyBytes2(abytesDoc(cipherText, ctLen, "cipherText"));
            const ekEmbedded = secretKey.subarray(dkPkeLen, dkPkeLen + pkLen);
            const storedHash = secretKey.subarray(dkPkeLen + pkLen, skLen - 32);
            if (!equalBytes(ekEmbedded, ek) || !equalBytes(storedHash, publicKeyHash))
              throw new Error("ML-KEM.decapsulate: secretKey does not match prepared publicKey");
            const z = secretKey.subarray(skLen - 32, skLen);
            const sponge = newSponge();
            const kr = new Uint8Array(64);
            let msg;
            let cipherText2;
            let Kbar;
            try {
              msg = decryptCore(cipherText, secretKey);
              hashG64(sponge, msg, publicKeyHash, kr);
              cipherText2 = encryptCore(tHat, A, null, msg, kr.subarray(32, 64), sponge);
              Kbar = shake256.create({ dkLen: 32 }).update(z).update(cipherText).digest();
              return selectKey(cipherText, cipherText2, kr.subarray(0, 32), Kbar);
            } finally {
              sponge.b.fill(0);
              kr.fill(0);
              if (msg !== void 0)
                msg.fill(0);
              if (cipherText2 !== void 0)
                cipherText2.fill(0);
              if (Kbar !== void 0)
                Kbar.fill(0);
            }
          },
          clean: () => {
            if (!cleaned) {
              tHat.fill(0);
              A.fill(0);
              cleaned = true;
            }
          }
        });
      }
    });
  }
  var ml_kem1024 = /* @__PURE__ */ (() => createKyber(PARAMS[1024], {
    cPackU: compressPack11,
    uDecompU: unpackDecompress11,
    cPackV: compressPack5,
    uDecompV: unpackDecompress5,
    cbd1: sampleCBD2
  }))();

  // core/node_modules/@noble/ciphers/utils.js
  function isBytes3(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle3 = (title) => title ? `"${title}" ` : "";
  function anumber3(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle3(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle3(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abytes3(value, length, title = "") {
    if (isBytes3(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber3(length, "length");
    const bytes = isBytes3(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle3(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function clean2(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  var isLE2 = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap2(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function equalBytes2(a, b) {
    a = abytes3(a);
    b = abytes3(b);
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function _checkExtraAAD(args, withAAD, start2 = 0) {
    for (let i = start2; i < args.length; i++) {
      if (isBytes3(args[i]))
        throw new TypeError(withAAD ? "AAD expected as a single argument" : "AAD not supported");
    }
  }
  function _consumeEncryption(consumed) {
    if (!consumed)
      return true;
    const error = new Error("cannot encrypt() twice with same key + nonce");
    Object.defineProperty(error, "code", { value: "ERR_CIPHER_ENCRYPT_TWICE" });
    throw error;
  }
  var wrapCipher = /* @__NO_SIDE_EFFECTS__ */ (params, constructor) => {
    function wrappedCipher(key, ...args) {
      abytes3(key, void 0, "key");
      if (params.nonceLength !== void 0) {
        const nonce = args[0];
        abytes3(nonce, params.varSizeNonce ? void 0 : params.nonceLength, "nonce");
        args[0] = copyBytes3(nonce);
      }
      const tagl = params.tagLength;
      const aadStart = params.nonceLength !== void 0 ? 1 : 0;
      if (!params.withAAD)
        _checkExtraAAD(args, false, aadStart);
      if (params.withAAD && args[aadStart] !== void 0)
        abytes3(args[aadStart], void 0, "AAD");
      const cipher = constructor(key, ...args);
      const checkOutput = (fnLength, output) => {
        if (output !== void 0) {
          if (fnLength !== 2)
            throw new TypeError("cipher output not supported");
          abytes3(output, void 0, "output");
        }
      };
      let consumed = false;
      const wrCipher = {
        encrypt(data, output) {
          consumed = _consumeEncryption(consumed);
          abytes3(data, void 0, "data");
          checkOutput(cipher.encrypt.length, output);
          return cipher.encrypt(data, output);
        },
        decrypt(data, output) {
          abytes3(data, void 0, "data");
          if (tagl && data.length < tagl)
            throw new Error('"ciphertext" expected length >= tagLength=' + tagl);
          checkOutput(cipher.decrypt.length, output);
          return cipher.decrypt(data, output);
        }
      };
      return wrCipher;
    }
    Object.assign(wrappedCipher, params);
    return wrappedCipher;
  };
  function copyBytes3(bytes) {
    abytes3(bytes);
    const res = new Uint8Array(bytes.length);
    res.set(bytes);
    return res;
  }

  // core/node_modules/@noble/ciphers/_polyval.js
  var BLOCK_SIZE = 16;
  var BIG_THRESHOLD = 512;
  var R8 = /* @__PURE__ */ (() => {
    const t = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      let r = 0;
      for (let b = 0; b < 8; b++)
        if (i & 1 << b)
          r ^= 3774873600 >>> 7 - b;
      t[i] = r;
    }
    return t;
  })();
  var W0 = /* @__PURE__ */ new Int32Array(1024);
  var W1 = /* @__PURE__ */ new Int32Array(1024);
  var W2 = /* @__PURE__ */ new Int32Array(1024);
  var W3 = /* @__PURE__ */ new Int32Array(1024);
  var ST = /* @__PURE__ */ new Int32Array(4);
  var PAD = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE);
  var be32 = (b, i) => b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
  var rbe32 = (b, i) => b[i + 3] << 24 | b[i + 2] << 16 | b[i + 1] << 8 | b[i];
  var putBE32 = (o, off, v) => {
    o[off] = v >>> 24;
    o[off + 1] = v >>> 16;
    o[off + 2] = v >>> 8;
    o[off + 3] = v;
  };
  function fillTables(w0, w1, w2, w3, tables, bits, h0, h1, h2, h3) {
    const n = 1 << bits;
    for (let t = 0; t < tables; t++) {
      const off = t * n;
      w0[off] = 0;
      w1[off] = 0;
      w2[off] = 0;
      w3[off] = 0;
      for (let bit = n >>> 1; bit >= 1; bit >>>= 1) {
        const idx = off + bit;
        w0[idx] = h0;
        w1[idx] = h1;
        w2[idx] = h2;
        w3[idx] = h3;
        const m = -(h3 & 1);
        h3 = h3 >>> 1 | h2 << 31;
        h2 = h2 >>> 1 | h1 << 31;
        h1 = h1 >>> 1 | h0 << 31;
        h0 = h0 >>> 1 ^ 3774873600 & m;
      }
      for (let i = 2; i < n; i <<= 1) {
        const bi = off + i;
        const b0 = w0[bi];
        const b1 = w1[bi];
        const b2 = w2[bi];
        const b3 = w3[bi];
        for (let j = 1; j < i; j++) {
          const ji = off + j;
          const di = bi + j;
          w0[di] = b0 ^ w0[ji];
          w1[di] = b1 ^ w1[ji];
          w2[di] = b2 ^ w2[ji];
          w3[di] = b3 ^ w3[ji];
        }
      }
    }
  }
  function mulBlock(w0, w1, w2, w3, big, s0, s1, s2, s3) {
    let z0 = 0;
    let z1 = 0;
    let z2 = 0;
    let z3 = 0;
    for (let wi = 3; wi >= 0; wi--) {
      let w = wi === 3 ? s3 : wi === 2 ? s2 : wi === 1 ? s1 : s0;
      if (big) {
        if (wi < 3) {
          const a = z3;
          z3 = z2;
          z2 = z1;
          z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
          z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        }
        const i0 = w >>> 24;
        const i1 = (w >>> 16 & 255) + 256;
        const i2 = (w >>> 8 & 255) + 512;
        const i3 = (w & 255) + 768;
        z0 ^= w0[i0] ^ w0[i1] ^ w0[i2] ^ w0[i3];
        z1 ^= w1[i0] ^ w1[i1] ^ w1[i2] ^ w1[i3];
        z2 ^= w2[i0] ^ w2[i1] ^ w2[i2] ^ w2[i3];
        z3 ^= w3[i0] ^ w3[i1] ^ w3[i2] ^ w3[i3];
      } else {
        for (let k = 0; k < 4; k++) {
          const r = R8[z3 & 255];
          z3 = z3 >>> 8 | z2 << 24;
          z2 = z2 >>> 8 | z1 << 24;
          z1 = z1 >>> 8 | z0 << 24;
          z0 = z0 >>> 8 ^ r;
          const hi = w >>> 4 & 15;
          const lo = (w & 15) + 16;
          z0 ^= w0[hi] ^ w0[lo];
          z1 ^= w1[hi] ^ w1[lo];
          z2 ^= w2[hi] ^ w2[lo];
          z3 ^= w3[hi] ^ w3[lo];
          w >>>= 8;
        }
      }
    }
    ST[0] = z0;
    ST[1] = z1;
    ST[2] = z2;
    ST[3] = z3;
  }
  function qm8ScratchBlocks(data, fullBytes, rev) {
    let s0 = ST[0], s1 = ST[1], s2 = ST[2], s3 = ST[3];
    if (!rev) {
      for (let p = 0; p < fullBytes; p += 16) {
        let i0 = s3 >>> 24 ^ data[p + 12], i1 = ((s3 >>> 16 ^ data[p + 13]) & 255) + 256;
        let i2 = ((s3 >>> 8 ^ data[p + 14]) & 255) + 512, i3 = ((s3 ^ data[p + 15]) & 255) + 768;
        let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        let a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s2 >>> 24 ^ data[p + 8];
        i1 = ((s2 >>> 16 ^ data[p + 9]) & 255) + 256;
        i2 = ((s2 >>> 8 ^ data[p + 10]) & 255) + 512;
        i3 = ((s2 ^ data[p + 11]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s1 >>> 24 ^ data[p + 4];
        i1 = ((s1 >>> 16 ^ data[p + 5]) & 255) + 256;
        i2 = ((s1 >>> 8 ^ data[p + 6]) & 255) + 512;
        i3 = ((s1 ^ data[p + 7]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s0 >>> 24 ^ data[p];
        i1 = ((s0 >>> 16 ^ data[p + 1]) & 255) + 256;
        i2 = ((s0 >>> 8 ^ data[p + 2]) & 255) + 512;
        i3 = ((s0 ^ data[p + 3]) & 255) + 768;
        s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      }
    } else {
      for (let p = 0; p < fullBytes; p += 16) {
        let i0 = s3 >>> 24 ^ data[p + 3], i1 = ((s3 >>> 16 ^ data[p + 2]) & 255) + 256;
        let i2 = ((s3 >>> 8 ^ data[p + 1]) & 255) + 512, i3 = ((s3 ^ data[p]) & 255) + 768;
        let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        let a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s2 >>> 24 ^ data[p + 7];
        i1 = ((s2 >>> 16 ^ data[p + 6]) & 255) + 256;
        i2 = ((s2 >>> 8 ^ data[p + 5]) & 255) + 512;
        i3 = ((s2 ^ data[p + 4]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s1 >>> 24 ^ data[p + 11];
        i1 = ((s1 >>> 16 ^ data[p + 10]) & 255) + 256;
        i2 = ((s1 >>> 8 ^ data[p + 9]) & 255) + 512;
        i3 = ((s1 ^ data[p + 8]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s0 >>> 24 ^ data[p + 15];
        i1 = ((s0 >>> 16 ^ data[p + 14]) & 255) + 256;
        i2 = ((s0 >>> 8 ^ data[p + 13]) & 255) + 512;
        i3 = ((s0 ^ data[p + 12]) & 255) + 768;
        s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      }
    }
    ST[0] = s0;
    ST[1] = s1;
    ST[2] = s2;
    ST[3] = s3;
  }
  function _ghashScratchInit(h0, h1, h2, h3, totalLen) {
    ST[0] = 0;
    ST[1] = 0;
    ST[2] = 0;
    ST[3] = 0;
    const big = totalLen > BIG_THRESHOLD;
    fillTables(W0, W1, W2, W3, big ? 4 : 2, big ? 8 : 4, h0, h1, h2, h3);
    return big ? 1024 : 32;
  }
  function _ghashScratchReset() {
    ST[0] = 0;
    ST[1] = 0;
    ST[2] = 0;
    ST[3] = 0;
  }
  function _ghashScratchUpdate(wipeLen, data, rev) {
    const len = data.length;
    const full = len - len % BLOCK_SIZE;
    if (full > 0) {
      if (wipeLen === 1024) {
        qm8ScratchBlocks(data, full, rev);
      } else {
        for (let p = 0; p < full; p += BLOCK_SIZE) {
          if (!rev) {
            mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(data, p), ST[1] ^ be32(data, p + 4), ST[2] ^ be32(data, p + 8), ST[3] ^ be32(data, p + 12));
          } else {
            mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(data, p + 12), ST[1] ^ rbe32(data, p + 8), ST[2] ^ rbe32(data, p + 4), ST[3] ^ rbe32(data, p));
          }
        }
      }
    }
    if (full < len) {
      PAD.fill(0);
      PAD.set(data.subarray(full));
      try {
        if (wipeLen === 1024)
          qm8ScratchBlocks(PAD, BLOCK_SIZE, rev);
        else if (!rev)
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(PAD, 0), ST[1] ^ be32(PAD, 4), ST[2] ^ be32(PAD, 8), ST[3] ^ be32(PAD, 12));
        else
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(PAD, 12), ST[1] ^ rbe32(PAD, 8), ST[2] ^ rbe32(PAD, 4), ST[3] ^ rbe32(PAD, 0));
      } finally {
        PAD.fill(0);
      }
    }
  }
  function _ghashScratchWord(wipeLen, w0, w1, w2, w3) {
    mulBlock(W0, W1, W2, W3, wipeLen === 1024, ST[0] ^ w0, ST[1] ^ w1, ST[2] ^ w2, ST[3] ^ w3);
  }
  function _ghashScratchState() {
    return ST;
  }
  function _ghashScratchDigest(out, off, m0, m1, m2, m3, rev) {
    putBE32(out, off, ST[0] ^ m0);
    putBE32(out, off + 4, ST[1] ^ m1);
    putBE32(out, off + 8, ST[2] ^ m2);
    putBE32(out, off + 12, ST[3] ^ m3);
    if (rev)
      out.subarray(off, off + BLOCK_SIZE).reverse();
  }
  function _ghashScratchWipe(wipeLen) {
    ST.fill(0);
    PAD.fill(0);
    W0.fill(0, 0, wipeLen);
    W1.fill(0, 0, wipeLen);
    W2.fill(0, 0, wipeLen);
    W3.fill(0, 0, wipeLen);
  }

  // core/node_modules/@noble/ciphers/aes.js
  var BLOCK_SIZE2 = 16;
  var POLY = 283;
  function validateKeyLength(key) {
    if (![16, 24, 32].includes(key.length))
      throw new Error('"aes key" expected Uint8Array of length 16/24/32, got length=' + key.length);
  }
  function mul2(n) {
    return n << 1 ^ POLY & -(n >> 7);
  }
  function mul(a, b) {
    let res = 0;
    for (; b > 0; b >>= 1) {
      res ^= a & -(b & 1);
      a = mul2(a);
    }
    return res;
  }
  var sbox = /* @__PURE__ */ (() => {
    const t = new Uint8Array(256);
    for (let i = 0, x = 1; i < 256; i++, x ^= mul2(x))
      t[i] = x;
    const box = new Uint8Array(256);
    box[0] = 99;
    for (let i = 0; i < 255; i++) {
      let x = t[255 - i];
      x |= x << 8;
      box[t[i]] = (x ^ x >> 4 ^ x >> 5 ^ x >> 6 ^ x >> 7 ^ 99) & 255;
    }
    clean2(t);
    return box;
  })();
  var rotr32_8 = (n) => n << 24 | n >>> 8;
  var rotl32_8 = (n) => n << 8 | n >>> 24;
  var genEncT = (shift) => {
    const t = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      const s = sbox[i];
      let v = mul(s, 3) << 24 | s << 16 | s << 8 | mul(s, 2);
      for (let k = 0; k < shift; k++)
        v = rotl32_8(v);
      t[i] = v;
    }
    return t;
  };
  var TE0 = /* @__PURE__ */ genEncT(0);
  var TE1 = /* @__PURE__ */ genEncT(1);
  var TE2 = /* @__PURE__ */ genEncT(2);
  var TE3 = /* @__PURE__ */ genEncT(3);
  var xPowers = /* @__PURE__ */ (() => {
    const p = new Uint8Array(16);
    for (let i = 0, x = 1; i < 16; i++, x = mul2(x))
      p[i] = x;
    return p;
  })();
  var XK = /* @__PURE__ */ new Int32Array(60);
  var BLK = /* @__PURE__ */ new Int32Array(4);
  var IO_CHUNK = /* @__PURE__ */ new Int32Array(1024);
  var CTR_TAIL = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
  var AEAD_TAG = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
  var le32 = (b, i) => b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24;
  var putLE32 = (o, i, v) => {
    o[i] = v;
    o[i + 1] = v >>> 8;
    o[i + 2] = v >>> 16;
    o[i + 3] = v >>> 24;
  };
  var subWord = (w) => sbox[w & 255] | sbox[w >>> 8 & 255] << 8 | sbox[w >>> 16 & 255] << 16 | sbox[w >>> 24] << 24;
  function expandKeyInto(key, out) {
    abytes3(key, void 0, "aes key");
    validateKeyLength(key);
    const len = key.length;
    const nk = len >>> 2;
    const totalWords = len + 28;
    for (let i = 0, p = 0; i < nk; i++, p += 4)
      out[i] = le32(key, p);
    for (let i = nk; i < totalWords; i++) {
      let t = out[i - 1];
      if (i % nk === 0)
        t = subWord(rotr32_8(t)) ^ xPowers[i / nk - 1];
      else if (nk > 6 && (i & 7) === 4)
        t = subWord(t);
      out[i] = out[i - nk] ^ t;
    }
    return totalWords;
  }
  function aesEncBlockXK(s0, s1, s2, s3, totalWords) {
    const rkEnd = totalWords - 4;
    s0 ^= XK[0];
    s1 ^= XK[1];
    s2 ^= XK[2];
    s3 ^= XK[3];
    let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
    for (let k = 4; k < rkEnd - 4; k += 8) {
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[k];
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[k + 1];
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[k + 2];
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[k + 3];
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ XK[k + 4];
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ XK[k + 5];
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ XK[k + 6];
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ XK[k + 7];
    }
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[rkEnd - 4];
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[rkEnd - 3];
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[rkEnd - 2];
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[rkEnd - 1];
    BLK[0] = (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ XK[rkEnd];
    BLK[1] = (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ XK[rkEnd + 1];
    BLK[2] = (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ XK[rkEnd + 2];
    BLK[3] = (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ XK[rkEnd + 3];
  }
  function ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o) {
    const m0 = XK[o], m1 = XK[o + 1], m2 = XK[o + 2], m3 = XK[o + 3];
    const m4 = XK[o + 4], m5 = XK[o + 5], m6 = XK[o + 6], m7 = XK[o + 7];
    const m8 = XK[o + 8], m9 = XK[o + 9], m10 = XK[o + 10], m11 = XK[o + 11];
    const m12 = XK[o + 12], m13 = XK[o + 13], m14 = XK[o + 14], m15 = XK[o + 15];
    const m16 = XK[o + 16], m17 = XK[o + 17], m18 = XK[o + 18], m19 = XK[o + 19];
    const m20 = XK[o + 20], m21 = XK[o + 21], m22 = XK[o + 22], m23 = XK[o + 23];
    const m24 = XK[o + 24], m25 = XK[o + 25], m26 = XK[o + 26], m27 = XK[o + 27];
    const m28 = XK[o + 28], m29 = XK[o + 29], m30 = XK[o + 30], m31 = XK[o + 31];
    const k12 = XK[12], k13 = XK[13], k14 = XK[14], k15 = XK[15];
    const k16 = XK[16], k17 = XK[17], k18 = XK[18], k19 = XK[19];
    const k20 = XK[20], k21 = XK[21], k22 = XK[22], k23 = XK[23];
    const k24 = XK[24], k25 = XK[25], k26 = XK[26], k27 = XK[27];
    for (; p < end; p += 4, lo++) {
      const rt0 = r1_t0_base ^ (isCtrLE ? TE0[lo ^ kb] : TE3[lo ^ kb]);
      let s0 = u0_base ^ TE0[rt0 & 255];
      let s1 = u1_base ^ TE3[rt0 >>> 24];
      let s2 = u2_base ^ TE2[rt0 >>> 16 & 255];
      let s3 = u3_base ^ TE1[rt0 >>> 8 & 255];
      let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
      if (o > 12) {
        t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k12;
        t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k13;
        t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k14;
        t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k15;
        s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k16;
        s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k17;
        s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k18;
        s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k19;
        if (o > 20) {
          t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k20;
          t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k21;
          t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k22;
          t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k23;
          s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k24;
          s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k25;
          s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k26;
          s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k27;
        }
      }
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m0;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m1;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m2;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m3;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m4;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m5;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m6;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m7;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m8;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m9;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m10;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m11;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m12;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m13;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m14;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m15;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m16;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m17;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m18;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m19;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m20;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m21;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m22;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m23;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m24;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m25;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m26;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m27;
      dst32[p] = src32[p] ^ (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ m28;
      dst32[p + 1] = src32[p + 1] ^ (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ m29;
      dst32[p + 2] = src32[p + 2] ^ (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ m30;
      dst32[p + 3] = src32[p + 3] ^ (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ m31;
    }
  }
  function ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src32, dst32, n32) {
    let ctrNum = (isCtrLE ? c0 : byteSwap2(c3)) >>> 0;
    if (n32 <= 8) {
      for (let p2 = 0; p2 < n32; p2 += 4) {
        if (isCtrLE)
          c0 = ctrNum;
        else
          c3 = byteSwap2(ctrNum);
        aesEncBlockXK(c0, c1, c2, c3, totalWords);
        dst32[p2] = src32[p2] ^ BLK[0];
        dst32[p2 + 1] = src32[p2 + 1] ^ BLK[1];
        dst32[p2 + 2] = src32[p2 + 2] ^ BLK[2];
        dst32[p2 + 3] = src32[p2 + 3] ^ BLK[3];
        ctrNum = ctrNum + 1 >>> 0;
        if (!isCtr32 && !isCtrLE && ctrNum === 0) {
          const w2 = byteSwap2(c2) + 1 >>> 0;
          c2 = byteSwap2(w2);
          if (w2 === 0) {
            const w1 = byteSwap2(c1) + 1 >>> 0;
            c1 = byteSwap2(w1);
            if (w1 === 0)
              c0 = byteSwap2(byteSwap2(c0) + 1 >>> 0);
          }
        }
      }
      if (isCtrLE)
        c0 = ctrNum;
      else
        c3 = byteSwap2(ctrNum);
      BLK[0] = c0;
      BLK[1] = c1;
      BLK[2] = c2;
      BLK[3] = c3;
      return;
    }
    const k0 = XK[0], k1 = XK[1], k2 = XK[2], k3 = XK[3];
    const k4 = XK[4], k5 = XK[5], k6 = XK[6], k7 = XK[7];
    const k8 = XK[8], k9 = XK[9], k10 = XK[10], k11 = XK[11];
    const o = totalWords - 32;
    const kb = isCtrLE ? k0 & 255 : k3 >>> 24;
    let r1_t0_base, r1_t1_part, r1_t2_part, r1_t3_part;
    if (isCtrLE) {
      const s1c = c1 ^ k1, s2c = c2 ^ k2, s3c = c3 ^ k3;
      r1_t0_base = TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ TE3[s3c >>> 24] ^ k4;
      r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE2[s3c >>> 16 & 255] ^ k5;
      r1_t2_part = TE0[s2c & 255] ^ TE1[s3c >>> 8 & 255] ^ TE3[s1c >>> 24] ^ k6;
      r1_t3_part = TE0[s3c & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
    } else {
      const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
      r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
      r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
      r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
      r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
    }
    let p = 0;
    while (p < n32) {
      const lo = ctrNum & 255;
      const remWords = 256 - lo << 2;
      const end = p + remWords < n32 ? p + remWords : n32;
      let t1i, t2i, t3i;
      if (isCtrLE) {
        const s0i = ctrNum ^ k0;
        t1i = r1_t1_part ^ TE3[s0i >>> 24];
        t2i = r1_t2_part ^ TE2[s0i >>> 16 & 255];
        t3i = r1_t3_part ^ TE1[s0i >>> 8 & 255];
      } else {
        const s3i = byteSwap2(ctrNum) ^ k3;
        t1i = r1_t1_part ^ TE2[s3i >>> 16 & 255];
        t2i = r1_t2_part ^ TE1[s3i >>> 8 & 255];
        t3i = r1_t3_part ^ TE0[s3i & 255];
      }
      const u0_base = TE1[t1i >>> 8 & 255] ^ TE2[t2i >>> 16 & 255] ^ TE3[t3i >>> 24] ^ k8;
      const u1_base = TE0[t1i & 255] ^ TE1[t2i >>> 8 & 255] ^ TE2[t3i >>> 16 & 255] ^ k9;
      const u2_base = TE0[t2i & 255] ^ TE1[t3i >>> 8 & 255] ^ TE3[t1i >>> 24] ^ k10;
      const u3_base = TE0[t3i & 255] ^ TE2[t1i >>> 16 & 255] ^ TE3[t2i >>> 24] ^ k11;
      ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o);
      const blocksDone = end - p >>> 2;
      const nextCtr = ctrNum + blocksDone >>> 0;
      if (!isCtr32 && !isCtrLE && nextCtr < ctrNum) {
        const w2 = byteSwap2(c2) + 1 >>> 0;
        c2 = byteSwap2(w2);
        if (w2 === 0) {
          const w1 = byteSwap2(c1) + 1 >>> 0;
          c1 = byteSwap2(w1);
          if (w1 === 0)
            c0 = byteSwap2(byteSwap2(c0) + 1 >>> 0);
        }
        const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
        r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
        r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
        r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
        r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
      }
      ctrNum = nextCtr;
      p = end;
    }
    if (isCtrLE)
      c0 = ctrNum;
    else
      c3 = byteSwap2(ctrNum);
    BLK[0] = c0;
    BLK[1] = c1;
    BLK[2] = c2;
    BLK[3] = c3;
  }
  var MAX_ALIGNED_CHUNK = 1073741824;
  function ctrCoreXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src, dst) {
    const len = src.length;
    const full = len - len % BLOCK_SIZE2;
    if (full > 0) {
      if (isLE2 && ((src.byteOffset | dst.byteOffset) & 3) === 0) {
        let off = 0;
        while (off < full) {
          const chunk = full - off > MAX_ALIGNED_CHUNK ? MAX_ALIGNED_CHUNK : full - off;
          const n32 = chunk >>> 2;
          const s32 = new Int32Array(src.buffer, src.byteOffset + off, n32);
          const d32 = new Int32Array(dst.buffer, dst.byteOffset + off, n32);
          ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, s32, d32, n32);
          c0 = BLK[0];
          c1 = BLK[1];
          c2 = BLK[2];
          c3 = BLK[3];
          off += chunk;
        }
      } else {
        try {
          let off = 0;
          while (off < full) {
            const chunk = full - off > 4096 ? 4096 : full - off;
            const n32 = chunk >>> 2;
            for (let i = 0, p = off; i < n32; i++, p += 4)
              IO_CHUNK[i] = le32(src, p);
            ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, IO_CHUNK, IO_CHUNK, n32);
            c0 = BLK[0];
            c1 = BLK[1];
            c2 = BLK[2];
            c3 = BLK[3];
            for (let i = 0, p = off; i < n32; i++, p += 4)
              putLE32(dst, p, IO_CHUNK[i]);
            off += chunk;
          }
        } finally {
          IO_CHUNK.fill(0);
        }
      }
    }
    if (full < len) {
      aesEncBlockXK(c0, c1, c2, c3, totalWords);
      try {
        putLE32(CTR_TAIL, 0, BLK[0]);
        putLE32(CTR_TAIL, 4, BLK[1]);
        putLE32(CTR_TAIL, 8, BLK[2]);
        putLE32(CTR_TAIL, 12, BLK[3]);
        for (let i = full, pos = 0; i < len; i++, pos++)
          dst[i] = src[i] ^ CTR_TAIL[pos];
      } finally {
        CTR_TAIL.fill(0);
      }
    }
    BLK[0] = c0;
    BLK[1] = c1;
    BLK[2] = c2;
    BLK[3] = c3;
  }
  function feedAeadLengths(wipeLen, aadLen, dataLen, rev) {
    const aBits = aadLen * 8;
    const dBits = dataLen * 8;
    const ahi = Math.floor(aBits / 4294967296) | 0;
    const alo = aBits | 0;
    const dhi = Math.floor(dBits / 4294967296) | 0;
    const dlo = dBits | 0;
    if (rev)
      _ghashScratchWord(wipeLen, dhi, dlo, ahi, alo);
    else
      _ghashScratchWord(wipeLen, ahi, alo, dhi, dlo);
  }
  var gcm = /* @__PURE__ */ wrapCipher({ blockSize: 16, nonceLength: 12, tagLength: 16, withAAD: true, varSizeNonce: true }, function aesgcm(key, nonce, AAD, ...extra) {
    _checkExtraAAD(extra, true);
    if (nonce.length < 8)
      throw new Error("aes/gcm: invalid nonce length");
    const tagLength = 16;
    const is96 = nonce.length === 12;
    function initGcm(tw, dataLen) {
      const aadLen = AAD ? AAD.length : 0;
      aesEncBlockXK(0, 0, 0, 0, tw);
      const macLen = is96 ? dataLen + aadLen : dataLen + aadLen + nonce.length;
      const wipeLen = _ghashScratchInit(byteSwap2(BLK[0]), byteSwap2(BLK[1]), byteSwap2(BLK[2]), byteSwap2(BLK[3]), macLen);
      let j0;
      let j1;
      let j2;
      let j3;
      if (is96) {
        j0 = le32(nonce, 0);
        j1 = le32(nonce, 4);
        j2 = le32(nonce, 8);
        j3 = 16777216;
      } else {
        _ghashScratchUpdate(wipeLen, nonce, false);
        const nb = nonce.length * 8;
        _ghashScratchWord(wipeLen, 0, 0, Math.floor(nb / 4294967296) | 0, nb | 0);
        const st = _ghashScratchState();
        j0 = byteSwap2(st[0]);
        j1 = byteSwap2(st[1]);
        j2 = byteSwap2(st[2]);
        j3 = byteSwap2(st[3]);
        _ghashScratchReset();
      }
      aesEncBlockXK(j0, j1, j2, j3, tw);
      const tm0 = byteSwap2(BLK[0]);
      const tm1 = byteSwap2(BLK[1]);
      const tm2 = byteSwap2(BLK[2]);
      const tm3 = byteSwap2(BLK[3]);
      const c3 = byteSwap2(byteSwap2(j3) + 1 >>> 0);
      return { wipeLen, aadLen, j0, j1, j2, c3, tm0, tm1, tm2, tm3 };
    }
    return {
      encrypt(plaintext) {
        const len = plaintext.length;
        let wipeLen = 0;
        try {
          const tw = expandKeyInto(key, XK);
          const out = new Uint8Array(len + tagLength);
          const g = initGcm(tw, len);
          wipeLen = g.wipeLen;
          const ct = out.subarray(0, len);
          ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, plaintext, ct);
          if (AAD && g.aadLen)
            _ghashScratchUpdate(wipeLen, AAD, false);
          if (len)
            _ghashScratchUpdate(wipeLen, ct, false);
          feedAeadLengths(wipeLen, g.aadLen, len, false);
          _ghashScratchDigest(out, len, g.tm0, g.tm1, g.tm2, g.tm3, false);
          return out;
        } finally {
          XK.fill(0);
          BLK.fill(0);
          if (wipeLen)
            _ghashScratchWipe(wipeLen);
        }
      },
      decrypt(ciphertext) {
        const data = ciphertext.subarray(0, -tagLength);
        const passedTag = ciphertext.subarray(-tagLength);
        const len = data.length;
        let wipeLen = 0;
        try {
          const tw = expandKeyInto(key, XK);
          const g = initGcm(tw, len);
          wipeLen = g.wipeLen;
          if (AAD && g.aadLen)
            _ghashScratchUpdate(wipeLen, AAD, false);
          if (len)
            _ghashScratchUpdate(wipeLen, data, false);
          feedAeadLengths(wipeLen, g.aadLen, len, false);
          _ghashScratchDigest(AEAD_TAG, 0, g.tm0, g.tm1, g.tm2, g.tm3, false);
          if (!equalBytes2(AEAD_TAG, passedTag))
            throw new Error("aes-gcm: invalid tag");
          const out = new Uint8Array(len);
          ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, data, out);
          return out;
        } finally {
          XK.fill(0);
          BLK.fill(0);
          AEAD_TAG.fill(0);
          if (wipeLen)
            _ghashScratchWipe(wipeLen);
        }
      }
    };
  });

  // core/src/primitives.mjs
  var enc = (s) => new TextEncoder().encode(s);
  var cat = (...arrs) => {
    const o = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
    let p = 0;
    for (const a of arrs) {
      o.set(a, p);
      p += a.length;
    }
    return o;
  };
  var eqBytes = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => v === b[i]);
  function randomBytes4(n) {
    const b = new Uint8Array(n);
    globalThis.crypto.getRandomValues(b);
    return b;
  }
  function constTimeEq(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  }
  var x25519KeyPair = () => {
    const priv = clampPrivate(randomBytes4(32));
    return { priv, pub: x25519.getPublicKey(priv) };
  };
  var x25519Pub = (priv) => x25519.getPublicKey(priv);
  var x25519DH = (priv, pub) => x25519.getSharedSecret(priv, pub);
  var encodeKey = (pub) => cat(Uint8Array.of(5), pub);
  var P = (1n << 255n) - 19n;
  var L = ed25519.Point.Fn.ORDER;
  function modInv(a, m) {
    let [or, r] = [(a % m + m) % m, m];
    let [os, s] = [1n, 0n];
    while (r !== 0n) {
      const q = or / r;
      [or, r] = [r, or - q * r];
      [os, s] = [s, os - q * s];
    }
    return (os % m + m) % m;
  }
  function clampPrivate(privBytes) {
    const b = Uint8Array.from(privBytes);
    b[0] &= 248;
    b[31] &= 127;
    b[31] |= 64;
    return b;
  }
  var leIntModL = (bytes) => bytesToNumberLE(bytes) % L;
  var XEDDSA_PREFIX = (() => {
    const p = new Uint8Array(32).fill(255);
    p[0] = 254;
    return p;
  })();
  function montToEdwardsPoint(uBytes, signBit = 0) {
    const u = bytesToNumberLE(uBytes) % P;
    const y = (u - 1n + P) % P * modInv((u + 1n) % P, P) % P;
    const yb = numberToBytesLE(y, 32);
    if (signBit) yb[31] |= 128;
    return ed25519.Point.fromBytes(yb);
  }
  function montToEdwardsPub(uBytes) {
    return montToEdwardsPoint(uBytes, 0);
  }
  function xeddsaSign(privBytes, msg, Z = randomBytes4(64)) {
    const a = leIntModL(privBytes);
    const Aenc = ed25519.Point.BASE.multiply(a).toBytes();
    const signBit = Aenc[31] & 128;
    const r = leIntModL(sha512(cat(XEDDSA_PREFIX, privBytes, msg, Z)));
    const R = ed25519.Point.BASE.multiply(r).toBytes();
    const h = leIntModL(sha512(cat(R, Aenc, msg)));
    const s = (r + h * a) % L;
    const sig = cat(R, numberToBytesLE(s, 32));
    sig[63] = sig[63] & 127 | signBit;
    return sig;
  }
  function xeddsaVerify(pubMontBytes, msg, sig) {
    try {
      if (!sig || sig.length !== 64) return false;
      const signBit = (sig[63] & 128) >> 7;
      const sBytes = Uint8Array.from(sig.slice(32, 64));
      sBytes[31] &= 127;
      if ((sBytes[31] & 224) !== 0) return false;
      const s = leIntModL(sBytes);
      const A = montToEdwardsPoint(pubMontBytes, signBit);
      const R = sig.slice(0, 32);
      const h = leIntModL(sha512(cat(R, A.toBytes(), msg)));
      const Rcheck = ed25519.Point.BASE.multiply(s).add(A.multiply(h).negate());
      return eqBytes(Rcheck.toBytes(), R);
    } catch {
      return false;
    }
  }
  function assertLargeOrderIdentity(pubMontBytes) {
    const A = montToEdwardsPub(pubMontBytes);
    const check = A.multiply(L - 1n).add(A);
    if (!check.equals(ed25519.Point.ZERO)) throw new Error("identity key not in prime-order subgroup");
    if (A.equals(ed25519.Point.ZERO)) throw new Error("identity key is identity point");
    return true;
  }
  var KDF_RK = (rk, dhOut) => {
    const out = hkdf(sha256, dhOut, rk, enc("WhisperRatchet"), 64);
    return { rk: out.slice(0, 32), ck: out.slice(32, 64) };
  };
  var chainStep = (ck) => hmac(sha256, ck, Uint8Array.of(2));
  var messageKeySeed = (ck) => hmac(sha256, ck, Uint8Array.of(1));
  function messageKeys(ck) {
    const seed = messageKeySeed(ck);
    const out = hkdf(sha256, seed, void 0, enc("WhisperMessageKeys"), 80);
    return { cipherKey: out.slice(0, 32), macKey: out.slice(32, 64), iv: out.slice(64, 80) };
  }
  var PQXDH_INFO = "WhisperText_X25519_SHA-256_CRYSTALS-KYBER-1024";
  function pqxdhDeriveInitialKeys({ dh1, dh2, dh3, dh4 = null, kyberSS }) {
    const secret = cat(new Uint8Array(32).fill(255), dh1, dh2, dh3, ...dh4 ? [dh4] : [], kyberSS);
    const okm = hkdf(sha256, secret, void 0, enc(PQXDH_INFO), 96);
    return { rootKey: okm.slice(0, 32), chainKey: okm.slice(32, 64), pqrSeed: okm.slice(64, 96), secretInput: secret };
  }
  var kemKeyGen = () => ml_kem1024.keygen();
  var kemEncaps = (pub) => ml_kem1024.encapsulate(pub);
  var kemDecaps = (ct, secret) => ml_kem1024.decapsulate(ct, secret);
  async function aeadEncrypt(mk, plaintext, ad) {
    const key = await globalThis.crypto.subtle.importKey("raw", mk.cipherKey, { name: "AES-CBC" }, false, ["encrypt"]);
    const ct = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: "AES-CBC", iv: mk.iv }, key, plaintext));
    const tag = hmac(sha256, mk.macKey, cat(ad, ct));
    return cat(ct, tag);
  }
  async function aeadDecrypt(mk, data, ad) {
    if (!data || data.length < 48) throw new Error("ciphertext too short");
    const ct = data.slice(0, data.length - 32), tag = data.slice(data.length - 32);
    const want = hmac(sha256, mk.macKey, cat(ad, ct));
    if (!constTimeEq(tag, want)) throw new Error("MAC verification failed");
    const key = await globalThis.crypto.subtle.importKey("raw", mk.cipherKey, { name: "AES-CBC" }, false, ["decrypt"]);
    return new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: "AES-CBC", iv: mk.iv }, key, ct));
  }
  function blobEncrypt(key, plaintext) {
    const nonce = randomBytes4(12);
    const ct = gcm(key, nonce).encrypt(plaintext);
    return { nonce, ct };
  }
  function blobDecrypt(key, nonce, ct) {
    return gcm(key, nonce).decrypt(ct);
  }
  function fingerprintHash(iterations, idBytes, keyBytes) {
    let buf = sha512(cat(Uint8Array.of(0, 0), keyBytes, idBytes, keyBytes));
    for (let i = 1; i < iterations; i++) buf = sha512(cat(buf, keyBytes));
    return buf;
  }
  function displayHalf(hashBytes) {
    let out = "";
    for (let i = 0; i < 6; i++) {
      let v = 0n;
      for (let j = 0; j < 5; j++) v = v << 8n | BigInt(hashBytes[i * 5 + j]);
      out += (v % 100000n).toString().padStart(5, "0");
    }
    return out;
  }
  function safetyNumber(localId, localKey, remoteId, remoteKey, iterations = 5200) {
    const lh = displayHalf(fingerprintHash(iterations, enc(localId), localKey));
    const rh = displayHalf(fingerprintHash(iterations, enc(remoteId), remoteKey));
    return lh < rh ? lh + rh : rh + lh;
  }

  // core/src/ratchet.mjs
  var MAX_SKIP = 1e3;
  var u32be = (n) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, false);
    return b;
  };
  var readU32be = (b, o) => new DataView(b.buffer, b.byteOffset + o, 4).getUint32(0, false);
  function encodeHeader(h) {
    return cat(h.dh, u32be(h.pn), u32be(h.n));
  }
  function decodeHeader(bytes) {
    if (!bytes || bytes.length !== 40) throw new Error("bad header length");
    return { dh: bytes.slice(0, 32), pn: readU32be(bytes, 32), n: readU32be(bytes, 36) };
  }
  function concatAD(ad, headerBytes) {
    return cat(u32be(ad.length), ad, headerBytes);
  }
  var RatchetState = class _RatchetState {
    constructor() {
      this.DHs = null;
      this.DHr = null;
      this.RK = null;
      this.CKs = null;
      this.CKr = null;
      this.Ns = 0;
      this.Nr = 0;
      this.PN = 0;
      this.MKSKIPPED = /* @__PURE__ */ new Map();
      this.pqrSeed = null;
    }
    static initAlice({ rootKey, chainKey, pqrSeed, aliceRatchetPair, bobRatchetPub }) {
      const s = new _RatchetState();
      s.RK = rootKey;
      s.CKs = chainKey;
      s.pqrSeed = pqrSeed ?? null;
      s.DHs = aliceRatchetPair;
      s.DHr = bobRatchetPub;
      return s;
    }
    static initBob({ rootKey, chainKey, pqrSeed, bobRatchetPair, aliceRatchetPub }) {
      const s = new _RatchetState();
      s.RK = rootKey;
      s.CKr = chainKey;
      s.pqrSeed = pqrSeed ?? null;
      s.DHs = bobRatchetPair;
      s.DHr = aliceRatchetPub;
      return s;
    }
    // When a party whose sending chain does not exist yet (Bob before his first
    // reply) sends, it performs the sending half of a DH ratchet step: fresh
    // ratchet pair, chain from KDF_RK(RK, DH(newPair, DHr)). This is what
    // randomizes Bob's first sending key (X3DH spec section 4.3).
    ensureSendingChain() {
      if (this.CKs !== null) return;
      if (!this.DHr) throw new Error("cannot send before receiving the peer ratchet key");
      this.DHs = x25519KeyPair();
      const out = KDF_RK(this.RK, x25519DH(this.DHs.priv, this.DHr));
      this.RK = out.rk;
      this.CKs = out.ck;
      this.PN = 0;
      this.Ns = 0;
    }
    async encrypt(plaintext, ad) {
      this.ensureSendingChain();
      const mk = messageKeys(this.CKs);
      this.CKs = chainStep(this.CKs);
      const header = { dh: this.DHs.pub, pn: this.PN, n: this.Ns };
      this.Ns += 1;
      const headerBytes = encodeHeader(header);
      const ct = await aeadEncrypt(mk, plaintext, concatAD(ad, headerBytes));
      return { header: headerBytes, ciphertext: ct };
    }
    skipMessageKeys(until) {
      if (this.Nr + MAX_SKIP < until) throw new Error("MAX_SKIP exceeded");
      if (this.CKr !== null) {
        while (this.Nr < until) {
          const mk = messageKeys(this.CKr);
          this.CKr = chainStep(this.CKr);
          this.MKSKIPPED.set(`${Buffer.from(this.DHr).toString("hex")}:${this.Nr}`, mk);
          this.Nr += 1;
        }
      }
    }
    dhRatchet(header) {
      this.PN = this.Ns;
      this.Ns = 0;
      this.Nr = 0;
      this.DHr = header.dh;
      let out = KDF_RK(this.RK, x25519DH(this.DHs.priv, this.DHr));
      this.RK = out.rk;
      this.CKr = out.ck;
      this.DHs = x25519KeyPair();
      out = KDF_RK(this.RK, x25519DH(this.DHs.priv, this.DHr));
      this.RK = out.rk;
      this.CKs = out.ck;
    }
    async decrypt(headerBytes, ciphertext, ad) {
      const header = decodeHeader(headerBytes);
      const key = `${Buffer.from(header.dh).toString("hex")}:${header.n}`;
      if (this.MKSKIPPED.has(key)) {
        const mk2 = this.MKSKIPPED.get(key);
        this.MKSKIPPED.delete(key);
        return aeadDecrypt(mk2, ciphertext, concatAD(ad, headerBytes));
      }
      const trial = this.clone();
      if (!eqBytes(header.dh, trial.DHr ?? new Uint8Array(0))) {
        trial.skipMessageKeys(header.pn);
        trial.dhRatchet(header);
      }
      trial.skipMessageKeys(header.n);
      const mk = messageKeys(trial.CKr);
      trial.CKr = chainStep(trial.CKr);
      trial.Nr += 1;
      const pt = await aeadDecrypt(mk, ciphertext, concatAD(ad, headerBytes));
      this.absorb(trial);
      return pt;
    }
    clone() {
      const s = new _RatchetState();
      s.DHs = this.DHs;
      s.DHr = this.DHr;
      s.RK = this.RK;
      s.CKs = this.CKs;
      s.CKr = this.CKr;
      s.Ns = this.Ns;
      s.Nr = this.Nr;
      s.PN = this.PN;
      s.pqrSeed = this.pqrSeed;
      s.MKSKIPPED = new Map(this.MKSKIPPED);
      return s;
    }
    absorb(o) {
      this.DHs = o.DHs;
      this.DHr = o.DHr;
      this.RK = o.RK;
      this.CKs = o.CKs;
      this.CKr = o.CKr;
      this.Ns = o.Ns;
      this.Nr = o.Nr;
      this.PN = o.PN;
      this.MKSKIPPED = o.MKSKIPPED;
      this.pqrSeed = o.pqrSeed;
    }
    // JSON-safe snapshot (hex) for the device store / harness audits.
    snapshot() {
      const h = (b) => b ? Buffer.from(b).toString("hex") : null;
      return {
        DHsPriv: h(this.DHs?.priv),
        DHsPub: h(this.DHs?.pub),
        DHr: h(this.DHr),
        RK: h(this.RK),
        CKs: h(this.CKs),
        CKr: h(this.CKr),
        Ns: this.Ns,
        Nr: this.Nr,
        PN: this.PN,
        skipped: [...this.MKSKIPPED.keys()],
        skippedKeys: [...this.MKSKIPPED.values()].map((mk) => ({ cipher: h(mk.cipherKey), mac: h(mk.macKey), iv: h(mk.iv) }))
      };
    }
  };

  // core/src/client.mjs
  var hex = (b) => Buffer.from(b).toString("hex");
  var sessionKeyOf = (member, device) => `${member}/${device}`;
  var cmpBytes = (a, b) => {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
  };
  function glareInitiationWins(mine, theirs) {
    if (mine.anchor && theirs.anchor) {
      const c = cmpBytes(mine.anchor, theirs.anchor);
      if (c !== 0) return c < 0;
    }
    return cmpBytes(mine.device, theirs.device) < 0;
  }
  var ADDR_DOMAIN = enc("jbo-messages-bundle-v1");
  var Device = class _Device {
    constructor(memberId, deviceId) {
      this.memberId = memberId;
      this.deviceId = deviceId;
      this.anchorPriv = null;
      this.anchorPubOverride = null;
      this.certCache = null;
      this.devicePair = null;
      this.spkPair = null;
      this.spkId = 1;
      this.oneTimePreKeys = /* @__PURE__ */ new Map();
      this.nextOpkId = 1;
      this.kyberPair = null;
      this.kyberId = 1;
      this.sessions = /* @__PURE__ */ new Map();
      this.retiredEks = /* @__PURE__ */ new Map();
      this.acceptedEks = /* @__PURE__ */ new Map();
      this.pinnedAnchors = /* @__PURE__ */ new Map();
      this.outbox = [];
      this.received = [];
    }
    static async create(memberId, deviceId, { anchorPriv = null } = {}) {
      const d = new _Device(memberId, deviceId);
      d.anchorPriv = anchorPriv ?? clampPrivate(randomBytes4(32));
      d.devicePair = x25519KeyPair();
      d.spkPair = x25519KeyPair();
      d.kyberPair = kemKeyGen();
      for (let i = 0; i < 10; i++) d.oneTimePreKeys.set(d.nextOpkId++, x25519KeyPair());
      return d;
    }
    anchorPub() {
      return this.anchorPubOverride ?? x25519Pub(this.anchorPriv);
    }
    cert() {
      if (this.certCache) return this.certCache;
      return xeddsaSign(this.anchorPriv, cat(ADDR_DOMAIN, encodeKey(this.devicePair.pub), enc(this.memberId), enc(this.deviceId)));
    }
    // Device linking: the primary device issues a certificate for a new device.
    // The new device never holds the anchor private key.
    static async link(primary, deviceId) {
      const d = new _Device(primary.memberId, deviceId);
      d.anchorPriv = null;
      d.anchorPubOverride = primary.anchorPub();
      d.devicePair = x25519KeyPair();
      d.spkPair = x25519KeyPair();
      d.kyberPair = kemKeyGen();
      for (let i = 0; i < 10; i++) d.oneTimePreKeys.set(d.nextOpkId++, x25519KeyPair());
      d.certCache = xeddsaSign(primary.anchorPriv, cat(ADDR_DOMAIN, encodeKey(d.devicePair.pub), enc(d.memberId), enc(deviceId)));
      return d;
    }
    bundle() {
      return {
        member: this.memberId,
        device: this.deviceId,
        anchorPub: this.anchorPub(),
        devicePub: this.devicePair.pub,
        deviceCert: this.cert(),
        spkId: this.spkId,
        spkPub: this.spkPair.pub,
        spkSig: xeddsaSign(this.devicePair.priv, encodeKey(this.spkPair.pub)),
        oneTimePreKeys: [...this.oneTimePreKeys.entries()].map(([id, kp]) => ({ id, pub: kp.pub })),
        kyberId: this.kyberId,
        kyberPub: this.kyberPair.publicKey,
        kyberSig: xeddsaSign(this.devicePair.priv, cat(Uint8Array.of(8), this.kyberPair.publicKey))
      };
    }
    async publish(server) {
      await server.publishBundle(this.memberId, this.deviceId, this.bundle());
    }
    safetyNumberFor(peerMember, peerAnchorPub) {
      return safetyNumber(this.memberId, encodeKey(this.anchorPub()), peerMember, encodeKey(peerAnchorPub));
    }
    // Verify a fetched bundle: anchor cert over the device key, device-key
    // signatures over SPK and Kyber prekey, large-order identity check.
    verifyBundle(bundle) {
      assertLargeOrderIdentity(bundle.devicePub);
      if (!xeddsaVerify(bundle.anchorPub, cat(ADDR_DOMAIN, encodeKey(bundle.devicePub), enc(bundle.member), enc(bundle.device)), bundle.deviceCert))
        throw new Error("device certificate does not verify under the member anchor");
      const pinned = this.pinnedAnchors.get(bundle.member);
      if (pinned && !eqBytes(pinned, bundle.anchorPub)) throw new Error("anchor key changed for " + bundle.member);
      if (!pinned) this.pinnedAnchors.set(bundle.member, bundle.anchorPub);
      if (!xeddsaVerify(bundle.devicePub, encodeKey(bundle.spkPub), bundle.spkSig)) throw new Error("signed prekey signature invalid");
      if (!xeddsaVerify(bundle.devicePub, cat(Uint8Array.of(8), bundle.kyberPub), bundle.kyberSig)) throw new Error("kyber prekey signature invalid");
      return true;
    }
    adFor(peerDevicePub) {
      return cat(encodeKey(this.devicePair.pub), encodeKey(peerDevicePub));
    }
    // Initiator side: PQXDH against a fetched bundle, then first ratchet message.
    async startSession(server, peerMember, peerDevice) {
      const bundle = await server.fetchBundle(peerMember, peerDevice);
      if (!bundle) throw new Error("no bundle for " + peerMember + "/" + peerDevice);
      this.verifyBundle(bundle);
      const ek = x25519KeyPair();
      const { cipherText: kyberCt, sharedSecret: kyberSS } = kemEncaps(bundle.kyberPub);
      const dh1 = x25519DH(this.devicePair.priv, bundle.spkPub);
      const dh2 = x25519DH(ek.priv, bundle.devicePub);
      const dh3 = x25519DH(ek.priv, bundle.spkPub);
      const dh4 = bundle.oneTimePreKey ? x25519DH(ek.priv, bundle.oneTimePreKey.pub) : null;
      const { rootKey, chainKey, pqrSeed } = pqxdhDeriveInitialKeys({ dh1, dh2, dh3, dh4, kyberSS });
      const state = RatchetState.initAlice({ rootKey, chainKey, pqrSeed, aliceRatchetPair: ek, bobRatchetPub: bundle.spkPub });
      const ad = this.adFor(bundle.devicePub);
      const sk = sessionKeyOf(peerMember, peerDevice);
      this.sessions.set(sk, { state, ad, established: false, role: "initiator", ekPub: ek.pub, pending: [] });
      return {
        preamble: {
          ekPub: ek.pub,
          spkId: bundle.spkId,
          opkId: bundle.oneTimePreKey?.id ?? null,
          kyberId: bundle.kyberId,
          kyberCt
        }
      };
    }
    // Responder side: build the session from an initial message's preamble.
    acceptSession(fromMember, fromDevice, fromDevicePub, preamble) {
      assertLargeOrderIdentity(fromDevicePub);
      const kyberSS = kemDecaps(preamble.kyberCt, this.kyberPair.secretKey);
      const dh1 = x25519DH(this.spkPair.priv, fromDevicePub);
      const dh2 = x25519DH(this.devicePair.priv, preamble.ekPub);
      const dh3 = x25519DH(this.spkPair.priv, preamble.ekPub);
      let dh4 = null;
      if (preamble.opkId !== null && preamble.opkId !== void 0) {
        const opk = this.oneTimePreKeys.get(preamble.opkId);
        if (!opk) throw new Error("one-time prekey already consumed");
        dh4 = x25519DH(opk.priv, preamble.ekPub);
        this.oneTimePreKeys.delete(preamble.opkId);
      }
      const { rootKey, chainKey, pqrSeed } = pqxdhDeriveInitialKeys({ dh1, dh2, dh3, dh4, kyberSS });
      const state = RatchetState.initBob({ rootKey, chainKey, pqrSeed, bobRatchetPair: this.spkPair, aliceRatchetPub: preamble.ekPub });
      const ad = cat(encodeKey(fromDevicePub), encodeKey(this.devicePair.pub));
      const sk = sessionKeyOf(fromMember, fromDevice);
      this.sessions.set(sk, { state, ad, established: true, role: "responder", ekPub: null, pending: [] });
      return sk;
    }
    ekSet(map, sk) {
      let s = map.get(sk);
      if (!s) {
        s = /* @__PURE__ */ new Set();
        map.set(sk, s);
      }
      return s;
    }
    // Retire OUR unanswered initiation after it lost glare: return the plaintexts
    // sent under it (for re-encryption under the winning session) and purge the
    // outbox of its queued envelopes — superseded by the re-sends, and the peer
    // drops anything stale by the same ephemeral-key match. Every envelope under
    // an unanswered initiation carries the initiation's ephemeral key as its
    // header ratchet key (no sending ratchet step can occur before the first
    // receipt), so the match is exact.
    retireOwnInitiation(sk) {
      const sess = this.sessions.get(sk);
      if (!sess) return [];
      const pending = sess.pending ?? [];
      if (sess.ekPub) {
        const ekHex = hex(sess.ekPub);
        this.outbox = this.outbox.filter((e) => {
          if (sessionKeyOf(e.to.member, e.to.device) !== sk) return true;
          if (e.preamble) return hex(e.preamble.ekPub) !== ekHex;
          return hex(decodeHeader(e.header).dh) !== ekHex;
        });
      }
      this.sessions.delete(sk);
      return pending;
    }
    // Decide an incoming initial envelope. Returns 'drop' (skip it entirely —
    // a losing or duplicate initiation) or the list of our in-flight plaintexts
    // to re-send under the session this envelope establishes ([] normally).
    resolveInitial(env) {
      const sk = sessionKeyOf(env.from.member, env.from.device);
      const ekHex = hex(env.preamble.ekPub);
      if (this.retiredEks.get(sk)?.has(ekHex)) return "drop";
      if (this.acceptedEks.get(sk)?.has(ekHex)) return "drop";
      const existing = this.sessions.get(sk);
      if (existing && existing.role === "initiator" && !existing.established) {
        const peerAnchor = this.pinnedAnchors.get(env.from.member) ?? env.fromAnchorPub ?? null;
        const oursWins = glareInitiationWins(
          { anchor: this.anchorPub(), device: this.devicePair.pub },
          { anchor: peerAnchor, device: env.fromDevicePub }
        );
        if (oursWins) {
          this.ekSet(this.retiredEks, sk).add(ekHex);
          return "drop";
        }
        const pending = this.retireOwnInitiation(sk);
        this.acceptSession(env.from.member, env.from.device, env.fromDevicePub, env.preamble);
        this.ekSet(this.acceptedEks, sk).add(ekHex);
        return pending;
      }
      this.acceptSession(env.from.member, env.from.device, env.fromDevicePub, env.preamble);
      this.ekSet(this.acceptedEks, sk).add(ekHex);
      return [];
    }
    // Re-encrypt plaintexts sent under a retired initiation, under the session
    // that won glare, preserving order and each message's kind. Plaintext never
    // leaves the device; only fresh ciphertext is posted (or queued offline).
    async resendPending(server, peerMember, peerDevice, pending) {
      const sess = this.sessions.get(sessionKeyOf(peerMember, peerDevice));
      if (!sess) throw new Error("no winning session to re-send under");
      for (const p of pending) {
        const { header, ciphertext } = await sess.state.encrypt(p.plaintext, sess.ad);
        const env = {
          to: { member: peerMember, device: peerDevice },
          from: { member: this.memberId, device: this.deviceId },
          kind: p.kind,
          preamble: null,
          header,
          ciphertext
        };
        try {
          await server.postEnvelope(env);
        } catch {
          this.outbox.push(env);
        }
      }
    }
    async encryptFor(server, peerMember, peerDevice, plaintext) {
      const sk = sessionKeyOf(peerMember, peerDevice);
      let sess = this.sessions.get(sk);
      let preamble = null;
      if (!sess) {
        ({ preamble } = await this.startSession(server, peerMember, peerDevice));
        sess = this.sessions.get(sk);
      }
      const { header, ciphertext } = await sess.state.encrypt(plaintext, sess.ad);
      if (sess.role === "initiator" && !sess.established)
        (sess.pending ??= []).push({ plaintext: Uint8Array.from(plaintext), kind: peerMember === this.memberId ? "sync" : "message" });
      return {
        to: { member: peerMember, device: peerDevice },
        from: { member: this.memberId, device: this.deviceId },
        kind: preamble ? "initial" : "message",
        preamble,
        header,
        ciphertext,
        fromDevicePub: preamble ? this.devicePair.pub : void 0,
        fromAnchorPub: preamble ? this.anchorPub() : void 0
      };
    }
    async send(server, peerMember, peerDevice, text) {
      const env = await this.encryptFor(server, peerMember, peerDevice, enc(text));
      try {
        await server.postEnvelope(env);
        return { delivered: true };
      } catch {
        this.outbox.push(env);
        return { delivered: false, queued: true };
      }
    }
    async flushOutbox(server) {
      let n = 0;
      while (this.outbox.length) {
        await server.postEnvelope(this.outbox[0]);
        this.outbox.shift();
        n++;
      }
      return n;
    }
    async receiveAll(server) {
      const envs = await server.fetchEnvelopes(this.memberId, this.deviceId);
      const out = [];
      for (const env of envs) {
        const sk = sessionKeyOf(env.from.member, env.from.device);
        let resend = null;
        if (env.kind === "initial") {
          const r = this.resolveInitial(env);
          if (r === "drop") continue;
          resend = r;
        } else if (this.retiredEks.get(sk)?.has(hex(decodeHeader(env.header).dh))) {
          continue;
        }
        const sess = this.sessions.get(sk);
        if (!sess) throw new Error("message for unknown session " + sk);
        const pt = await sess.state.decrypt(env.header, env.ciphertext, sess.ad);
        if (sess.role === "initiator" && !sess.established) {
          sess.established = true;
          sess.pending = [];
        }
        const text = new TextDecoder().decode(pt);
        const rec = { from: env.from, text, kind: env.kind };
        this.received.push(rec);
        out.push(rec);
        if (resend && resend.length) await this.resendPending(server, env.from.member, env.from.device, resend);
      }
      return out;
    }
    // Recovery: the member-held recovery key encrypts a blob holding the anchor
    // private key. The server stores ciphertext only.
    makeRecoveryBlob(recoveryKey) {
      const payload = cat(this.anchorPriv, enc("|" + this.memberId));
      return blobEncrypt(recoveryKey, payload);
    }
    static async joinViaRecovery(server, memberId, deviceId, recoveryKey) {
      const blob = await server.getRecoveryBlob(memberId);
      if (!blob) throw new Error("no recovery blob stored");
      const payload = blobDecrypt(recoveryKey, blob.nonce, blob.ct);
      const anchorPriv = payload.slice(0, 32);
      if (new TextDecoder().decode(payload.slice(32)) !== "|" + memberId) throw new Error("recovery blob member mismatch");
      const d = await _Device.create(memberId, deviceId, { anchorPriv });
      return d;
    }
    // Full local-state dump (for the forward-secrecy audit in the harness).
    auditDump() {
      const sess = {};
      for (const [k, v] of this.sessions) sess[k] = v.state.snapshot();
      return JSON.stringify({
        member: this.memberId,
        device: this.deviceId,
        anchorPriv: this.anchorPriv ? hex(this.anchorPriv) : null,
        devicePriv: hex(this.devicePair.priv),
        spkPriv: hex(this.spkPair.priv),
        sessions: sess,
        received: this.received
      });
    }
  };
  var Member = class {
    constructor(id) {
      this.id = id;
      this.devices = /* @__PURE__ */ new Map();
    }
    addDevice(d) {
      this.devices.set(d.deviceId, d);
      return d;
    }
    // Fan-out: encrypt separately to every device of the recipient and to the
    // sender's own other devices (sync copies), each over its own session.
    async sendText(server, fromDevice, toMember, text) {
      const results = [];
      const targets = [];
      for (const dev of await server.listDevices(toMember.id)) targets.push({ member: toMember.id, device: dev, sync: false });
      for (const dev of this.devices.keys()) if (dev !== fromDevice.deviceId) targets.push({ member: this.id, device: dev, sync: true });
      for (const t of targets) {
        const env = await fromDevice.encryptFor(server, t.member, t.device, enc(text));
        env.kind = env.preamble ? "initial" : t.sync ? "sync" : "message";
        if (t.sync) env.kind = env.preamble ? "initial" : "sync";
        try {
          await server.postEnvelope(env);
          results.push({ ...t, delivered: true });
        } catch {
          fromDevice.outbox.push(env);
          results.push({ ...t, delivered: false, queued: true });
        }
      }
      return results;
    }
  };

  // live-app/codec.js
  var HexBuf = class extends Uint8Array {
    toString(enc2) {
      if (enc2 === "hex") return [...this].map((x) => x.toString(16).padStart(2, "0")).join("");
      return Uint8Array.prototype.toString.call(this);
    }
  };
  if (typeof globalThis.Buffer === "undefined") {
    globalThis.Buffer = {
      from(input, enc2) {
        if (typeof input === "string" && enc2 === "hex") {
          const b2 = new HexBuf(input.length / 2);
          for (let i = 0; i < b2.length; i++) b2[i] = parseInt(input.slice(i * 2, i * 2 + 2), 16);
          return b2;
        }
        const b = new HexBuf(input.length);
        b.set(input);
        return b;
      }
    };
  }
  var b64 = (bytes) => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) {
      s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    }
    return btoa(s);
  };
  var unb64 = (s) => {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  function encVal(v) {
    if (v instanceof Uint8Array) return { $u8: b64(v) };
    if (Array.isArray(v)) return v.map(encVal);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encVal(x)]));
    return v;
  }
  function decVal(v) {
    if (Array.isArray(v)) return v.map(decVal);
    if (v && typeof v === "object") {
      if (typeof v.$u8 === "string" && Object.keys(v).length === 1) return unb64(v.$u8);
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decVal(x)]));
    }
    return v;
  }
  var hx = (b) => b ? Buffer.from(b).toString("hex") : null;
  var ux = (s) => s ? Uint8Array.from(Buffer.from(s, "hex")) : null;

  // live-app/idb.js
  var DB_NAME = "jbo-messages-v1";
  var STORES = ["identity", "prekeys", "sessions", "peers", "outbox", "messages", "meta"];
  var dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  async function idbGet(store, key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(store, "readonly").objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbPut(store, key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(store, "readwrite").objectStore(store).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // live-app/relay.js
  var API = "https://comments.johnbryantoneal.workers.dev";
  function sessionToken() {
    try {
      return localStorage.getItem("jbo-session") || "";
    } catch (e) {
      return "";
    }
  }
  var HttpRelay = class {
    constructor() {
      this.base = API;
    }
    async call(method, path, body) {
      const headers = { "X-Comments-Request": "1" };
      const tok = sessionToken();
      if (tok) headers["Authorization"] = "Bearer " + tok;
      if (body !== void 0) headers["Content-Type"] = "application/json";
      const res = await fetch(this.base + path, {
        method,
        headers,
        credentials: "include",
        body: body !== void 0 ? JSON.stringify(body) : void 0
      });
      let data = null;
      try {
        data = await res.json();
      } catch (e) {
      }
      if (!res.ok) {
        const err = new Error(data && data.error || "relay answered " + res.status);
        err.status = res.status;
        throw err;
      }
      return data;
    }
    // --- the member session itself ---------------------------------
    async me() {
      try {
        const d = await this.call("GET", "/me");
        if (d && d.session) {
          try {
            localStorage.setItem("jbo-session", d.session);
          } catch (e) {
          }
        }
        return d && d.user ? d.user : null;
      } catch (e) {
        return null;
      }
    }
    async members() {
      const d = await this.call("GET", "/members");
      return d && d.members || [];
    }
    // --- the core's server interface --------------------------------
    async publishBundle(member, device, bundle) {
      await this.call("POST", "/messages/bundle", { device, bundle: encVal(bundle) });
    }
    async fetchBundle(member, device) {
      try {
        const d = await this.call("GET", "/messages/bundle?member=" + encodeURIComponent(member) + "&device=" + encodeURIComponent(device));
        return decVal(d.bundle);
      } catch (e) {
        if (e.status === 404) return null;
        throw e;
      }
    }
    async listDevices(member) {
      const d = await this.call("GET", "/messages/devices?member=" + encodeURIComponent(member));
      return d && d.devices || [];
    }
    async postEnvelope(env) {
      await this.call("POST", "/messages/send", { envelope: encVal(env) });
    }
    async fetchEnvelopes(member, device) {
      const d = await this.call("GET", "/messages/inbox?device=" + encodeURIComponent(device));
      return (d && d.envelopes || []).map((e) => decVal(e));
    }
    async unreadCount(member, device) {
      const d = await this.call("GET", "/messages/unread?device=" + encodeURIComponent(device));
      return d && d.unread || 0;
    }
    async putRecoveryBlob(member, blob) {
      await this.call("POST", "/messages/recovery", { blob: encVal(blob) });
    }
    async getRecoveryBlob(member) {
      const d = await this.call("GET", "/messages/recovery");
      return d && d.blob ? decVal(d.blob) : null;
    }
  };

  // live-app/app.js
  function personFrom(member) {
    const name = member.name || "Member";
    const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    let h = 0;
    const s = String(member.id);
    for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i) >>> 0;
    const hues = ["#7bc47f", "#f59e0b", "#4da6ff", "#e07856", "#b48ce0", "#4fc4b5"];
    return { id: String(member.id), name, avatar: member.avatar || null, initials, hue: hues[h % hues.length] };
  }
  function restoreRatchet(snap) {
    const s = new RatchetState();
    s.DHs = snap.DHsPriv ? { priv: ux(snap.DHsPriv), pub: ux(snap.DHsPub) } : null;
    s.DHr = ux(snap.DHr);
    s.RK = ux(snap.RK);
    s.CKs = ux(snap.CKs);
    s.CKr = ux(snap.CKr);
    s.Ns = snap.Ns;
    s.Nr = snap.Nr;
    s.PN = snap.PN;
    (snap.skipped || []).forEach((k, i) => {
      const v = snap.skippedKeys[i];
      s.MKSKIPPED.set(k, { cipherKey: ux(v.cipher), macKey: ux(v.mac), iv: ux(v.iv) });
    });
    return s;
  }
  function serializeSession(v) {
    return {
      snap: v.state.snapshot(),
      ad: hx(v.ad),
      established: v.established,
      role: v.role || null,
      ekPub: hx(v.ekPub),
      pending: (v.pending || []).map((p) => ({ plaintext: hx(p.plaintext), kind: p.kind }))
    };
  }
  function restoreSession(v) {
    return {
      state: restoreRatchet(v.snap),
      ad: ux(v.ad),
      established: v.established,
      role: v.role || null,
      ekPub: ux(v.ekPub),
      pending: (v.pending || []).map((p) => ({ plaintext: ux(p.plaintext), kind: p.kind }))
    };
  }
  var newDeviceId = () => "d-" + hx(randomBytes4(6));
  var World = class _World {
    constructor(me, people2) {
      this.relay = new HttpRelay();
      this.me = String(me.id);
      this.mePerson = personFrom(me);
      this.people = {};
      for (const p of people2) this.people[String(p.id)] = personFrom(p);
      this.member = new Member(this.me);
      this.device = null;
      this.logs = {};
      this.unread = {};
      this.timers = {};
      this.verified = {};
      this.msgSeq = 0;
      this.recoveryKeyHex = null;
      this.myDevices = [];
      for (const id of Object.keys(this.people)) this.ensureConv(id);
    }
    ensureConv(id) {
      if (!this.logs[id]) {
        this.logs[id] = [];
        this.unread[id] = 0;
        this.timers[id] = 0;
        this.verified[id] = false;
      }
    }
    myDevice() {
      return this.device;
    }
    get MY_DEVICE_ID() {
      return this.device ? this.device.deviceId : null;
    }
    /* ---------- identity setup ---------- */
    async hasRelayDevices() {
      try {
        return (await this.relay.listDevices(this.me)).length > 0;
      } catch (e) {
        return false;
      }
    }
    async createFirstDevice() {
      const deviceId = newDeviceId();
      const d = await Device.create(this.me, deviceId);
      this.adoptDevice(d);
      await d.publish(this.relay);
      await this.makeRecovery();
      await this.persist();
      return d;
    }
    adoptDevice(d) {
      this.device = d;
      this.member.addDevice(d);
    }
    async makeRecovery() {
      const key = randomBytes4(32);
      this.recoveryKeyHex = hx(key);
      const blob = this.device.makeRecoveryBlob(key);
      await this.relay.putRecoveryBlob(this.me, blob);
      await this.persist();
      return this.recoveryKeyHex;
    }
    async joinWithRecovery(keyHex) {
      const key = ux((keyHex || "").replace(/\s+/g, ""));
      if (!key || key.length !== 32) throw new Error("recovery key must be 32 bytes");
      const deviceId = newDeviceId();
      const d = await Device.joinViaRecovery(this.relay, this.me, deviceId, key);
      this.adoptDevice(d);
      await d.publish(this.relay);
      this.recoveryKeyHex = hx(key);
      await this.persist();
      return d;
    }
    /* Device linking (ARCH §7): the new device makes its own keys and
       shows a code; a signed-in device signs its certificate with the
       anchor and publishes its bundle; the new device then adopts the
       certificate and republishes under its own hand. The anchor
       private key never leaves the signing device. */
    async prepareLinkDevice() {
      const deviceId = newDeviceId();
      const d = new Device(this.me, deviceId);
      d.devicePair = x25519KeyPair();
      d.spkPair = x25519KeyPair();
      d.kyberPair = kemKeyGen();
      for (let i = 0; i < 10; i++) d.oneTimePreKeys.set(d.nextOpkId++, x25519KeyPair());
      this.pendingLinkDevice = d;
      const payload = {
        app: "jbo-messages-link",
        member: this.me,
        device: deviceId,
        devicePub: hx(d.devicePair.pub),
        spkPub: hx(d.spkPair.pub),
        spkSig: hx(xeddsaSign(d.devicePair.priv, encodeKey(d.spkPair.pub))),
        kyberPub: hx(d.kyberPair.publicKey),
        kyberSig: hx(xeddsaSign(d.devicePair.priv, cat(Uint8Array.of(8), d.kyberPair.publicKey))),
        oneTimePreKeys: [...d.oneTimePreKeys.entries()].map(([id, kp]) => ({ id, pub: hx(kp.pub) }))
      };
      return { device: d, payload: JSON.stringify(payload) };
    }
    async signInLinkDevice(payloadText) {
      let p;
      try {
        p = JSON.parse(payloadText);
      } catch (e) {
        throw new Error("that code is not a device code");
      }
      if (!p || p.app !== "jbo-messages-link" || p.member !== this.me) throw new Error("that code belongs to a different account");
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(p.device || "")) throw new Error("that code names no device");
      const cert = xeddsaSign(
        this.device.anchorPriv,
        cat(enc("jbo-messages-bundle-v1"), encodeKey(ux(p.devicePub)), enc(this.me), enc(p.device))
      );
      const bundle = {
        member: this.me,
        device: p.device,
        anchorPub: this.device.anchorPub(),
        devicePub: ux(p.devicePub),
        deviceCert: cert,
        spkId: 1,
        spkPub: ux(p.spkPub),
        spkSig: ux(p.spkSig),
        oneTimePreKeys: p.oneTimePreKeys.map((k) => ({ id: k.id, pub: ux(k.pub) })),
        kyberId: 1,
        kyberPub: ux(p.kyberPub),
        kyberSig: ux(p.kyberSig)
      };
      await this.relay.publishBundle(this.me, p.device, bundle);
      return p.device;
    }
    async adoptLinkedDevice() {
      const d = this.pendingLinkDevice;
      if (!d) throw new Error("no device waiting to be linked");
      const devices = await this.relay.listDevices(this.me);
      if (!devices.includes(d.deviceId)) return false;
      const bundle = await this.relay.fetchBundle(this.me, d.deviceId);
      if (!bundle) return false;
      if (hx(bundle.devicePub) !== hx(d.devicePair.pub)) throw new Error("the published bundle names a different device key");
      d.anchorPubOverride = bundle.anchorPub;
      d.certCache = bundle.deviceCert;
      this.adoptDevice(d);
      await d.publish(this.relay);
      this.pendingLinkDevice = null;
      await this.persist();
      return true;
    }
    /* ---------- sending ---------- */
    async refreshMyDevices() {
      try {
        this.myDevices = await this.relay.listDevices(this.me);
        for (const id of this.myDevices) {
          if (!this.member.devices.has(id)) this.member.devices.set(id, { deviceId: id });
        }
      } catch (e) {
      }
    }
    nextId() {
      return "m" + ++this.msgSeq + "-" + Math.floor(Math.random() * 1e6).toString(36);
    }
    async surfaceSend(toMember, body, tsOverride = null) {
      await this.drainSurface();
      await this.refreshMyDevices();
      const id = this.nextId();
      const payload = { t: "text", id, body, ts: tsOverride ?? Date.now(), conv: toMember };
      await this.member.sendText(this.relay, this.device, this.memberFor(toMember), JSON.stringify(payload));
      const entry = { id, dir: "out", body, ts: payload.ts, state: "sent", reactions: {}, expiresAt: null };
      try {
        if ((await this.relay.listDevices(toMember)).length === 0) entry.pending = true;
      } catch (e) {
      }
      this.logs[toMember].push(entry);
      await this.flushOutbox();
      await this.persist();
      return entry;
    }
    // A member who has not set up Messages yet has no device to
    // encrypt to: their copy waits in this device's outbox-log
    // (pending flag on the entry) and is sealed and sent, under the
    // same message id, on the first sync that finds their devices.
    async flushPending() {
      for (const conv of Object.keys(this.logs)) {
        const pending = this.logs[conv].filter((e) => e.pending);
        if (!pending.length) continue;
        let devices = [];
        try {
          devices = await this.relay.listDevices(conv);
        } catch (e) {
          continue;
        }
        if (!devices.length) continue;
        for (const e of pending) {
          const payload = { t: "text", id: e.id, body: e.body, ts: e.ts, conv };
          await this.member.sendText(this.relay, this.device, this.memberFor(conv), JSON.stringify(payload));
          delete e.pending;
        }
        await this.flushOutbox();
        await this.persist();
      }
    }
    memberFor(id) {
      const m = new Member(id);
      return m;
    }
    async surfaceSendControl(toMember, payload) {
      await this.refreshMyDevices();
      await this.member.sendText(this.relay, this.device, this.memberFor(toMember), JSON.stringify(payload));
      await this.flushOutbox();
    }
    async flushOutbox() {
      if (this.device && this.device.outbox.length) {
        try {
          await this.device.flushOutbox(this.relay);
        } catch (e) {
        }
        await this.persist();
      }
    }
    /* ---------- receiving ---------- */
    async drainSurface() {
      if (!this.device) return [];
      let got;
      try {
        got = await this.device.receiveAll(this.relay);
      } catch (e) {
        return [];
      }
      const events = [];
      for (const m of got) {
        let p;
        try {
          p = JSON.parse(m.text);
        } catch {
          continue;
        }
        const from = m.from.member;
        const mine = from === this.me;
        if (p.t === "text") {
          const conv = mine ? p.conv : from;
          if (!conv || !this.people[conv]) continue;
          this.ensureConv(conv);
          if (this.logs[conv].some((e) => e.id === p.id)) continue;
          const entry = { id: p.id, dir: mine ? "out" : "in", body: p.body, ts: p.ts, state: mine ? "sent" : "delivered", reactions: {}, expiresAt: null };
          this.logs[conv].push(entry);
          events.push({ kind: "text", from: conv, entry, sync: mine });
          if (!mine) await this.surfaceSendControl(from, { t: "receipt", for: p.id, state: "delivered" });
        } else if (p.t === "receipt") {
          this.applyReceipt(from, p);
          if (!mine) events.push({ kind: "receipt", from });
        } else if (p.t === "reaction") {
          this.applyReaction(from, p);
          if (!mine) events.push({ kind: "reaction", from });
        } else if (p.t === "timer") {
          if (!mine) {
            this.applyTimer(from, p);
            events.push({ kind: "timer", from });
          } else if (p.conv) this.applyTimer(p.conv, { ...p, fromMe: true });
        }
      }
      if (got.length) await this.persist();
      return events;
    }
    async markRead(member) {
      this.ensureConv(member);
      const pending = this.logs[member].filter((e) => e.dir === "in" && e.state !== "read");
      if (!pending.length) {
        if (this.unread[member]) {
          this.unread[member] = 0;
          await this.persist();
        }
        return;
      }
      for (const e of pending) {
        e.state = "read";
        if (this.timers[member] > 0 && !e.expiresAt) e.expiresAt = Date.now() + this.timers[member] * 1e3;
        await this.surfaceSendControl(member, { t: "receipt", for: e.id, state: "read" });
      }
      this.unread[member] = 0;
      await this.persist();
    }
    applyReceipt(from, p) {
      for (const conv of Object.keys(this.logs)) {
        const e = this.logs[conv].find((x) => x.id === p.for);
        if (!e) continue;
        if (e.dir === "out") {
          if (p.state === "read" || e.state !== "read") e.state = p.state;
          if (p.state === "read" && this.timers[conv] > 0 && !e.expiresAt) e.expiresAt = Date.now() + this.timers[conv] * 1e3;
        } else if (p.state === "read") {
          e.state = "read";
        }
      }
    }
    applyReaction(from, p) {
      for (const conv of Object.keys(this.logs)) {
        const e = this.logs[conv].find((x) => x.id === p.for);
        if (!e) continue;
        e.reactions[p.emoji] = e.reactions[p.emoji] || [];
        const i = e.reactions[p.emoji].indexOf(from);
        if (p.on && i < 0) e.reactions[p.emoji].push(from);
        if (!p.on && i >= 0) e.reactions[p.emoji].splice(i, 1);
        if (!e.reactions[p.emoji].length) delete e.reactions[p.emoji];
      }
    }
    applyTimer(from, p) {
      this.ensureConv(from);
      this.timers[from] = p.seconds;
      const ts = p.ts || Date.now();
      if (this.logs[from].some((e) => e.sys && e.timerTs === ts)) return;
      const name = p.fromMe ? "You" : (this.people[from]?.name || "They").split(" ")[0];
      this.logs[from].push({ sys: true, ts, timerTs: ts, text: timerLine(p.seconds, name) });
    }
    async setTimer(member, seconds) {
      const ts = Date.now();
      this.timers[member] = seconds;
      this.logs[member].push({ sys: true, ts, timerTs: ts, text: timerLine(seconds, "You") });
      await this.surfaceSendControl(member, { t: "timer", seconds, conv: member, ts });
      await this.persist();
    }
    async toggleReaction(member, entry, emoji) {
      const mine = (entry.reactions[emoji] || []).includes(this.me);
      const on = !mine;
      this.applyReaction(this.me, { for: entry.id, emoji, on });
      await this.surfaceSendControl(member, { t: "reaction", for: entry.id, emoji, on });
      await this.persist();
    }
    /* ---------- safety numbers ---------- */
    async safetyFor(member) {
      let anchor = this.device.pinnedAnchors.get(member);
      if (!anchor) {
        const devices = await this.relay.listDevices(member);
        if (!devices.length) return null;
        const bundle = await this.relay.fetchBundle(member, devices[0]);
        if (!bundle) return null;
        this.device.verifyBundle(bundle);
        anchor = bundle.anchorPub;
        await this.persist();
      }
      return this.device.safetyNumberFor(member, anchor);
    }
    /* ---------- expiry ---------- */
    sweepExpired() {
      const now = Date.now();
      let changed = false;
      for (const conv of Object.keys(this.logs)) {
        const before = this.logs[conv].length;
        this.logs[conv] = this.logs[conv].filter((e) => !e.expiresAt || e.expiresAt > now);
        if (this.logs[conv].length !== before) changed = true;
      }
      if (changed) this.persist();
      return changed;
    }
    /* ---------- persistence (IndexedDB, §5) ---------- */
    async persist() {
      const d = this.device;
      if (!d) return;
      try {
        await idbPut("meta", "deviceId", d.deviceId);
        await idbPut("meta", "recoveryKeyHex", this.recoveryKeyHex);
        await idbPut("identity", "self", {
          memberId: d.memberId,
          deviceId: d.deviceId,
          anchorPriv: hx(d.anchorPriv),
          anchorPubOverride: hx(d.anchorPubOverride),
          certCache: hx(d.certCache)
        });
        await idbPut("prekeys", "self", {
          devicePair: { priv: hx(d.devicePair.priv), pub: hx(d.devicePair.pub) },
          spkPair: { priv: hx(d.spkPair.priv), pub: hx(d.spkPair.pub) },
          spkId: d.spkId,
          kyber: { publicKey: hx(d.kyberPair.publicKey), secretKey: hx(d.kyberPair.secretKey) },
          kyberId: d.kyberId,
          oneTimePreKeys: [...d.oneTimePreKeys.entries()].map(([id, kp]) => [id, { priv: hx(kp.priv), pub: hx(kp.pub) }]),
          nextOpkId: d.nextOpkId
        });
        const sessions = {};
        for (const [k, v] of d.sessions) sessions[k] = serializeSession(v);
        await idbPut("sessions", "all", sessions);
        await idbPut("sessions", "retiredEks", Object.fromEntries([...d.retiredEks.entries()].map(([k, s]) => [k, [...s]])));
        await idbPut("sessions", "acceptedEks", Object.fromEntries([...d.acceptedEks.entries()].map(([k, s]) => [k, [...s]])));
        await idbPut("peers", "pinned", [...d.pinnedAnchors.entries()].map(([k, v]) => [k, hx(v)]));
        await idbPut("peers", "verified", this.verified);
        await idbPut("outbox", "queue", d.outbox.map((e) => encVal(e)));
        await idbPut("messages", "logs", this.logs);
        await idbPut("messages", "timers", this.timers);
        await idbPut("messages", "unread", this.unread);
        await idbPut("messages", "msgSeq", this.msgSeq);
      } catch (e) {
      }
    }
    static async restore(me, people2) {
      const identity = await idbGet("identity", "self");
      if (!identity || identity.memberId !== String(me.id)) return null;
      const w = new _World(me, people2);
      const pre = await idbGet("prekeys", "self");
      const d = new Device(identity.memberId, identity.deviceId);
      d.anchorPriv = ux(identity.anchorPriv);
      d.anchorPubOverride = ux(identity.anchorPubOverride);
      d.certCache = ux(identity.certCache);
      d.devicePair = { priv: ux(pre.devicePair.priv), pub: ux(pre.devicePair.pub) };
      d.spkPair = { priv: ux(pre.spkPair.priv), pub: ux(pre.spkPair.pub) };
      d.spkId = pre.spkId;
      d.kyberPair = { publicKey: ux(pre.kyber.publicKey), secretKey: ux(pre.kyber.secretKey) };
      d.kyberId = pre.kyberId;
      d.oneTimePreKeys = new Map(pre.oneTimePreKeys.map(([id, kp]) => [id, { priv: ux(kp.priv), pub: ux(kp.pub) }]));
      d.nextOpkId = pre.nextOpkId;
      const sessions = await idbGet("sessions", "all") || {};
      for (const [k, v] of Object.entries(sessions)) d.sessions.set(k, restoreSession(v));
      const retired = await idbGet("sessions", "retiredEks") || {};
      for (const [k, s] of Object.entries(retired)) d.retiredEks.set(k, new Set(s));
      const accepted = await idbGet("sessions", "acceptedEks") || {};
      for (const [k, s] of Object.entries(accepted)) d.acceptedEks.set(k, new Set(s));
      const pinned = await idbGet("peers", "pinned") || [];
      d.pinnedAnchors = new Map(pinned.map(([k, v]) => [k, ux(v)]));
      d.outbox = (await idbGet("outbox", "queue") || []).map((e) => decVal(e));
      w.adoptDevice(d);
      w.verified = await idbGet("peers", "verified") || {};
      w.logs = await idbGet("messages", "logs") || {};
      w.timers = await idbGet("messages", "timers") || {};
      w.unread = await idbGet("messages", "unread") || {};
      w.msgSeq = await idbGet("messages", "msgSeq") || 0;
      w.recoveryKeyHex = await idbGet("meta", "recoveryKeyHex");
      for (const id of Object.keys(w.people)) w.ensureConv(id);
      for (const id of Object.keys(w.logs)) w.ensureConv(id);
      return w;
    }
  };
  function timerLine(seconds, who) {
    if (!seconds) return who + " turned off disappearing messages.";
    const names = { 30: "30 seconds", 300: "5 minutes", 3600: "1 hour", 86400: "1 day", 604800: "1 week" };
    return who + " set disappearing messages to " + (names[seconds] || seconds + " seconds") + ". New messages vanish that long after they are read.";
  }

  // live-app/register.js
  async function withSetupLock(fn) {
    if (typeof navigator !== "undefined" && navigator.locks && navigator.locks.request) {
      return navigator.locks.request("jbo-msg-setup", fn);
    }
    return fn();
  }

  // live-app/ui.js
  var import_qrcode = __toESM(require_browser());
  var $ = (s, r = document) => r.querySelector(s);
  var $$ = (s, r = document) => [...r.querySelectorAll(s)];
  var esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var world = null;
  var openConv = null;
  var searchState = { q: "", ids: [], idx: 0 };
  var REACTIONS = ["\u2764", "\u{1F44D}", "\u{1F602}", "\u{1F62E}"];
  var TIMER_OPTIONS = [0, 30, 300, 3600, 86400, 604800];
  var TIMER_NAMES = { 0: "Off", 30: "30 seconds", 300: "5 minutes", 3600: "1 hour", 86400: "1 day", 604800: "1 week" };
  var people = () => world.people;
  var person = (id) => world.people[id] || { id, name: "Member", initials: "?", hue: "#888", avatar: null };
  function fmtTime(ts) {
    const d = new Date(ts), now = /* @__PURE__ */ new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  function dayLabel(ts) {
    const d = new Date(ts), now = /* @__PURE__ */ new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  }
  function groupNumber(sn) {
    return sn.replace(/(.{5})/g, "$1 ").trim();
  }
  function avatar(p, size = 44) {
    if (p.avatar) return `<img class="msg-avatar" style="width:${size}px;height:${size}px;object-fit:cover" src="${esc(p.avatar)}" alt="" aria-hidden="true">`;
    return `<span class="msg-avatar" style="--ah:${p.hue};width:${size}px;height:${size}px" aria-hidden="true">${esc(p.initials)}</span>`;
  }
  function stateMark(state) {
    const one = '<svg viewBox="0 0 16 12" class="tick"><path d="M1 6.5 5.5 11 15 1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const two = '<svg viewBox="0 0 22 12" class="tick"><path d="M1.5 7 5 10.5 13 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M9.5 7 13 10.5 21 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    if (state === "sent") return `<span class="msg-state" title="Sent">${one}</span>`;
    if (state === "delivered") return `<span class="msg-state" title="Delivered">${two}</span>`;
    return `<span class="msg-state read" title="Read">${two}</span>`;
  }
  function verifiedMark(member) {
    return world.verified[member] ? '<span class="msg-verified" title="Verified \u2014 safety numbers compared">\u2713</span>' : "";
  }
  function lastEntry(member) {
    const log = world.logs[member] || [];
    if (!log.length) return null;
    return log.reduce((a, b) => b.ts >= a.ts ? b : a);
  }
  function sortedLog(member) {
    return [...world.logs[member] || []].sort((a, b) => a.ts - b.ts);
  }
  function statusLine(member) {
    const e = lastEntry(member);
    if (world.unread[member] > 0) return world.unread[member] === 1 ? "1 new message" : world.unread[member] + " new messages";
    if (world.timers[member] > 0) return "Disappearing messages \xB7 " + TIMER_NAMES[world.timers[member]];
    if (!e) return "No messages yet";
    if (e.sys) return "Disappearing messages changed";
    return e.dir === "out" ? e.state === "read" ? "Read" : e.state === "delivered" ? "Delivered" : "Sent" : "Delivered to you";
  }
  function renderList() {
    const wrap = $("#conv-list");
    if (!wrap || !world) return;
    const members = Object.keys(people()).sort((a, b) => (lastEntry(b)?.ts || 0) - (lastEntry(a)?.ts || 0));
    wrap.innerHTML = members.map((m) => {
      const p = person(m), e = lastEntry(m), un = world.unread[m];
      return `<button class="msg-row${openConv === m ? " open" : ""}" data-open="${m}" aria-label="Conversation with ${esc(p.name)}">
      ${avatar(p)}
      <span class="msg-row-main">
        <span class="msg-row-top"><span class="msg-row-name">${esc(p.name)} ${verifiedMark(m)}</span><span class="msg-row-time">${e ? fmtTime(e.ts) : ""}</span></span>
        <span class="msg-row-line">${esc(statusLine(m))}</span>
      </span>
      ${un ? `<span class="msg-count" aria-label="${un} unread">${un}</span>` : ""}
    </button>`;
    }).join("");
    $$("#conv-list [data-open]").forEach((b) => b.addEventListener("click", () => openConversation(b.dataset.open)));
    const total = Object.values(world.unread).reduce((a, b) => a + b, 0);
    const badge = $("#list-unread-badge");
    badge.hidden = total === 0;
    badge.textContent = total;
  }
  function bubbleHTML(member, e) {
    if (e.sys) return `<div class="msg-sys" data-sys>${esc(e.text)}</div>`;
    const reactions = Object.entries(e.reactions || {}).filter(([, who]) => who.length);
    const rx = reactions.length ? `<span class="msg-rx">${reactions.map(([em, who]) => `<span class="msg-rx-pill" title="${who.map((w) => w === world.me ? world.mePerson.name : person(w).name).join(", ")}">${em}<span>${who.length}</span></span>`).join("")}</span>` : "";
    let body = esc(e.body);
    if (searchState.q && body.toLowerCase().includes(searchState.q)) {
      const q = searchState.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      body = body.replace(new RegExp("(" + q + ")", "gi"), "<mark>$1</mark>");
    }
    const mine = e.dir === "out";
    return `<div class="msg-line ${mine ? "mine" : "theirs"}" data-mid="${e.id}">
    <div class="msg-bubble" data-bubble="${e.id}" tabindex="0" aria-label="${mine ? "You said" : person(member).name + " said"}: ${esc(e.body)}">${body}${rx}</div>
    <div class="msg-meta">${fmtTime(e.ts)}${mine ? stateMark(e.state) : ""}</div>
  </div>`;
  }
  function renderThread(stick = false) {
    const t = $("#thread");
    if (!t || !openConv) return;
    const wasNearBottom = t.scrollHeight - t.scrollTop - t.clientHeight < 90;
    const prevScroll = t.scrollTop;
    const log = sortedLog(openConv);
    let html = "", lastDay = "";
    for (const e of log) {
      const dl = dayLabel(e.ts);
      if (dl !== lastDay) {
        html += `<div class="msg-day">${dl}</div>`;
        lastDay = dl;
      }
      html += bubbleHTML(openConv, e);
    }
    if (world.timers[openConv] > 0) {
      html += `<div class="msg-sys">${esc(timerLine(world.timers[openConv], "Disappearing messages are on"))} The timer runs from the moment a message is read.</div>`;
    }
    $("#thread-inner").innerHTML = html || '<div class="msg-sys">No messages yet. Say hello.</div>';
    $$("#thread [data-bubble]").forEach((b) => attachBubbleGestures(b));
    if (stick || wasNearBottom) t.scrollTop = t.scrollHeight;
    else t.scrollTop = prevScroll;
  }
  function renderTitle() {
    if (!openConv) return;
    const p = person(openConv);
    $("#conv-title-avatar").innerHTML = avatar(p, 36);
    $("#conv-title-name").innerHTML = esc(p.name) + " " + verifiedMark(openConv);
    $("#btn-verify").classList.toggle("done", !!world.verified[openConv]);
    $("#btn-verify").innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="m9 11.5 2 2 4-4"/></svg> <span class="vword">' + (world.verified[openConv] ? "Verified" : "Verify") + "</span>";
    $("#btn-verify").setAttribute("aria-label", world.verified[openConv] ? "Verified \u2014 safety numbers compared" : "Verify this contact");
    const t = world.timers[openConv];
    $("#timer-label").textContent = t > 0 ? TIMER_NAMES[t] : "";
    $("#composer-timer-note").textContent = t > 0 ? "Disappearing \xB7 " + TIMER_NAMES[t] : "";
  }
  async function openConversation(member) {
    openConv = member;
    document.body.classList.add("conv-open");
    $("#pane-empty").hidden = true;
    $("#pane-conv").hidden = false;
    renderList();
    renderTitle();
    renderThread(true);
    if (matchMedia("(max-width: 760px)").matches) $("#messages").scrollIntoView({ block: "start" });
    await world.markRead(member);
    renderList();
    renderThread();
    saveUI();
    $("#composer-input").focus({ preventScroll: true });
  }
  function closeConversation() {
    const listScroll = $("#msg-list-scroll").scrollTop;
    openConv = null;
    document.body.classList.remove("conv-open");
    $("#pane-conv").hidden = true;
    $("#pane-empty").hidden = false;
    renderList();
    $("#msg-list-scroll").scrollTop = listScroll;
    saveUI();
  }
  async function sendCurrent() {
    const input = $("#composer-input");
    const text = input.value.trim();
    if (!text || !openConv) return;
    input.value = "";
    autosize(input);
    await world.surfaceSend(openConv, text);
    renderList();
    renderThread(true);
    await syncNow();
  }
  function autosize(input) {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
    $("#btn-send").classList.toggle("ready", input.value.trim().length > 0);
  }
  var pushTimer = null;
  function showPush() {
    const total = Object.values(world.unread).reduce((a, b) => a + b, 0);
    if (!total) return;
    $("#push-count").textContent = total === 1 ? "1 unread" : total + " unread";
    const card = $("#push-card");
    card.hidden = false;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      card.hidden = true;
    }, 7e3);
  }
  async function syncNow() {
    if (!world || !world.device) return;
    await world.flushOutbox();
    await world.flushPending();
    const events = await world.drainSurface();
    let touchedOpen = false;
    for (const ev of events) {
      if (ev.kind === "text" && !ev.sync) {
        if (ev.from === openConv) {
          await world.markRead(ev.from);
          touchedOpen = true;
        } else {
          world.unread[ev.from] = (world.unread[ev.from] || 0) + 1;
          world.persist();
          showPush();
        }
      } else if (ev.from === openConv) touchedOpen = true;
    }
    renderList();
    if (touchedOpen && openConv) {
      renderTitle();
      renderThread();
    }
  }
  var pressTimer = null;
  function attachBubbleGestures(b) {
    const openBar = (ev) => {
      ev.preventDefault();
      showReactionBar(b);
    };
    b.addEventListener("contextmenu", openBar);
    b.addEventListener("pointerdown", () => {
      pressTimer = setTimeout(() => showReactionBar(b), 450);
    });
    ["pointerup", "pointerleave", "pointermove"].forEach((t) => b.addEventListener(t, () => clearTimeout(pressTimer)));
    b.addEventListener("dblclick", async () => {
      const entry = world.logs[openConv].find((x) => x.id === b.dataset.bubble);
      if (entry) {
        await world.toggleReaction(openConv, entry, "\u2764");
        renderThread();
      }
    });
  }
  function showReactionBar(anchor) {
    closeReactionBar();
    const bar = document.createElement("div");
    bar.className = "msg-reactbar";
    bar.id = "reactbar";
    bar.innerHTML = REACTIONS.map((em) => `<button data-rx="${em}" aria-label="React ${em}">${em}</button>`).join("");
    document.body.appendChild(bar);
    const r = anchor.getBoundingClientRect();
    bar.style.left = Math.max(8, Math.min(r.left, innerWidth - 190)) + "px";
    bar.style.top = Math.max(8, r.top - 52) + "px";
    $$("button", bar).forEach((btn) => btn.addEventListener("click", async () => {
      const entry = world.logs[openConv].find((x) => x.id === anchor.dataset.bubble);
      closeReactionBar();
      if (entry) {
        await world.toggleReaction(openConv, entry, btn.dataset.rx);
        renderThread();
      }
    }));
    setTimeout(() => document.addEventListener("pointerdown", barOutside, { once: true }), 0);
  }
  function barOutside(e) {
    if (!e.target.closest("#reactbar")) closeReactionBar();
  }
  function closeReactionBar() {
    $("#reactbar")?.remove();
  }
  function runSearch() {
    const q = $("#search-input").value.trim().toLowerCase();
    searchState.q = q;
    searchState.idx = 0;
    searchState.ids = q ? world.logs[openConv].filter((e) => !e.sys && e.body.toLowerCase().includes(q)).map((e) => e.id) : [];
    renderThread();
    updateSearchCount();
    jumpToMatch(0);
  }
  function updateSearchCount() {
    $("#search-count").textContent = searchState.ids.length ? searchState.idx + 1 + " of " + searchState.ids.length : searchState.q ? "No matches" : "";
  }
  function jumpToMatch(i) {
    if (!searchState.ids.length) return;
    searchState.idx = (i + searchState.ids.length) % searchState.ids.length;
    const el = $(`#thread [data-mid="${searchState.ids[searchState.idx]}"]`);
    el?.scrollIntoView({ block: "center" });
    updateSearchCount();
  }
  function openSheet(html) {
    $("#sheet-body").innerHTML = html;
    $("#scrim").hidden = false;
    $("#sheet").hidden = false;
    document.body.classList.add("sheet-open");
  }
  function closeSheet() {
    $("#scrim").hidden = true;
    $("#sheet").hidden = true;
    document.body.classList.remove("sheet-open");
    if (openConv) renderThread();
  }
  async function sheetPeople() {
    const members = Object.values(people());
    openSheet(`<h3 class="sheet-h">New message</h3><p class="sheet-sub">Choose a person. Only the two of you can read what you send.</p><p class="sheet-sub">One moment\u2026</p>`);
    const states = await Promise.all(members.map(async (p) => {
      let ready = false;
      try {
        ready = (await world.relay.listDevices(String(p.id))).length > 0;
      } catch (e) {
      }
      return { p, ready };
    }));
    if ($("#sheet").hidden) return;
    const rows = states.map(({ p, ready }) => ready ? `<button class="msg-person" data-person="${p.id}">${avatar(p, 40)}<span>${esc(p.name)}</span></button>` : `<div class="msg-person static">${avatar(p, 40)}<span>${esc(p.name)}</span><span class="msg-device-state">Hasn\u2019t signed in yet</span></div>`).join("");
    $("#sheet-body").innerHTML = `<h3 class="sheet-h">New message</h3><p class="sheet-sub">Choose a person. Only the two of you can read what you send.</p>${rows}`;
    $$("#sheet-body [data-person]").forEach((b) => b.addEventListener("click", () => {
      closeSheet();
      openConversation(b.dataset.person);
    }));
  }
  async function sheetVerify(member) {
    const p = person(member);
    openSheet(`<h3 class="sheet-h">Verify with ${esc(p.name.split(" ")[0])}</h3><p class="sheet-sub">Reading the safety number\u2026</p>`);
    const sn = await world.safetyFor(member);
    if (!sn) {
      $("#sheet-body").innerHTML = `<h3 class="sheet-h">Verify with ${esc(p.name.split(" ")[0])}</h3>
      <p class="sheet-sub">${esc(p.name)} has not set up Messages yet, so there is no safety number to compare. It appears the moment they join.</p>`;
      return;
    }
    const groups = groupNumber(sn).split(" ");
    const grid = groups.map((g) => `<span>${g}</span>`).join("");
    openSheet(`<h3 class="sheet-h">Verify with ${esc(p.name.split(" ")[0])}</h3>
    <p class="sheet-sub">Compare with the numbers on ${esc(p.name)}'s phone, aloud or side by side. If every group matches, no one is in between.</p>
    <div class="msg-safety" aria-label="Safety number">${grid}</div>
    <p class="sheet-sub">The number is the person's, not the phone's \u2014 the same on every device, changing only if their identity key changes.</p>
    <div class="sheet-actions"><button class="btn-accent" id="verify-match">These numbers match</button><button class="btn-quiet" id="verify-nomatch">They don't match</button></div>
    <p class="sheet-warn" id="verify-warn" hidden>Do not tap \u201Cmatch\u201D until the numbers agree. If they never agree, stop and talk in person first.</p>`);
    $("#verify-match").addEventListener("click", () => {
      world.verified[member] = true;
      world.persist();
      closeSheet();
      renderTitle();
      renderList();
    });
    $("#verify-nomatch").addEventListener("click", () => {
      $("#verify-warn").hidden = false;
    });
  }
  function sheetTimer(member) {
    const cur = world.timers[member];
    const rows = TIMER_OPTIONS.map((s) => `<button class="msg-person" data-timer="${s}"><span class="msg-timer-name">${TIMER_NAMES[s]}${s ? " after reading" : ""}</span><span class="msg-timer-check">${s === cur ? "\u2713" : ""}</span></button>`).join("");
    openSheet(`<h3 class="sheet-h">Disappearing messages</h3>
    <p class="sheet-sub">One setting for the whole conversation \u2014 ${esc(person(member).name.split(" ")[0])} sees the same setting you do, and either of you can change it. The change is announced in the conversation, never silent.</p>${rows}`);
    $$("#sheet-body [data-timer]").forEach((b) => b.addEventListener("click", async () => {
      await world.setTimer(member, Number(b.dataset.timer));
      closeSheet();
      renderTitle();
      renderThread();
      renderList();
    }));
  }
  async function sheetDevices() {
    await world.refreshMyDevices();
    const mine = world.device.deviceId;
    const rows = world.myDevices.map((id) => `<div class="msg-person static">${avatar(world.mePerson, 40)}<span>${esc(world.mePerson.name.split(" ")[0])}'s ${id === mine ? "device \u2014 this one" : "linked device"}</span><span class="msg-device-state">${id === mine ? "This device" : "Linked"}</span></div>`).join("");
    openSheet(`<h3 class="sheet-h">Your devices</h3>
    <p class="sheet-sub">Every device here holds its own keys and can read your conversations. The list is yours alone \u2014 no one else sees it.</p>
    ${rows || '<p class="sheet-sub">This device is still being set up.</p>'}
    <div class="sheet-actions"><button class="btn-accent" id="dev-link">Link a new device</button><button class="btn-quiet" id="dev-recovery">Your recovery key</button></div>`);
    $("#dev-link").addEventListener("click", sheetLink);
    $("#dev-recovery").addEventListener("click", sheetRecovery);
  }
  function sheetLink() {
    openSheet(`<h3 class="sheet-h">Link a new device</h3>
    <p class="sheet-sub">On the new device, open Messages and choose \u201CLink to my account\u201D. It shows a code. Paste that code here \u2014 your device signs that device in, and your identity key itself never leaves this device.</p>
    <div class="msg-joinrow"><input id="link-input" type="text" autocomplete="off" spellcheck="false" placeholder="The new device's code" aria-label="The new device's code"><button class="btn-accent" id="link-sign">Sign it in</button></div>
    <p class="sheet-warn" id="link-error" hidden>That code could not be signed in. Check it and try again.</p>
    <p class="sheet-ok" id="link-ok" hidden>Signed in. The new device can now read new messages.</p>`);
    $("#link-sign").addEventListener("click", async () => {
      $("#link-error").hidden = true;
      $("#link-ok").hidden = true;
      try {
        await world.signInLinkDevice($("#link-input").value.trim());
        $("#link-ok").hidden = false;
      } catch (e) {
        $("#link-error").hidden = false;
      }
    });
  }
  function sheetRecovery() {
    const has = !!world.recoveryKeyHex;
    const shown = has ? groupNumber(world.recoveryKeyHex) : "";
    openSheet(`<h3 class="sheet-h">Your recovery key</h3>
    <p class="sheet-sub"><b>Your recovery key is yours alone</b> \u2014 the only key that can bring your identity to a new device. We never see it and cannot replace it. Lose it and your devices too, and old messages stay locked.</p>
    ${has ? `<div class="msg-safety small">${shown.split(" ").map((g) => `<span>${g}</span>`).join("")}</div>
    <p class="sheet-sub">The site stores your identity sealed under this key (AES-256-GCM) and cannot open it. Keep the key somewhere only you can reach.</p>` : `<div class="sheet-actions"><button class="btn-accent" id="rec-make">Create my recovery key</button></div>`}
    <h4 class="sheet-h4">Join on a new device</h4>
    <p class="sheet-sub">On a new device, choose \u201CUse my recovery key\u201D when Messages asks how to join \u2014 the same key, typed there, brings your identity to that device. A wrong key opens nothing \u2014 the lock simply refuses.</p>`);
    $("#rec-make")?.addEventListener("click", async () => {
      await world.makeRecovery();
      sheetRecovery();
    });
  }
  function showSetup() {
    $("#messages").hidden = true;
    $("#msg-setup").hidden = false;
  }
  async function wireSetup() {
    $("#setup-recovery-join").addEventListener("click", async () => {
      $("#setup-error").hidden = true;
      try {
        await world.joinWithRecovery($("#setup-recovery-input").value);
        await startSurface();
      } catch (e) {
        $("#setup-error").hidden = false;
      }
    });
    $("#setup-link-start").addEventListener("click", async () => {
      const { payload } = await world.prepareLinkDevice();
      $("#setup-link-box").hidden = false;
      $("#setup-link-code").textContent = payload;
      await import_qrcode.default.toCanvas($("#setup-link-qr"), payload, { width: 220, margin: 1 });
      const poll = setInterval(async () => {
        try {
          if (await world.adoptLinkedDevice()) {
            clearInterval(poll);
            await startSurface();
          }
        } catch (e) {
        }
      }, 3e3);
    });
  }
  function saveUI() {
    try {
      sessionStorage.setItem("jbo-msg-ui", JSON.stringify({
        openConv,
        threadScroll: $("#thread")?.scrollTop || 0,
        listScroll: $("#msg-list-scroll")?.scrollTop || 0
      }));
    } catch (e) {
    }
  }
  function restoreUI() {
    try {
      const nav = performance.getEntriesByType("navigation")[0];
      if (!nav || nav.type !== "reload" && nav.type !== "back_forward") return;
      const s = JSON.parse(sessionStorage.getItem("jbo-msg-ui") || "null");
      if (!s) return;
      if (s.openConv && world.people[s.openConv]) {
        openConv = s.openConv;
        document.body.classList.add("conv-open");
        $("#pane-empty").hidden = true;
        $("#pane-conv").hidden = false;
        renderTitle();
        renderThread();
        $("#thread").scrollTop = s.threadScroll;
      }
      $("#msg-list-scroll").scrollTop = s.listScroll || 0;
    } catch (e) {
    }
  }
  async function startSurface() {
    $("#msg-setup").hidden = true;
    $("#msg-signedout").hidden = true;
    $("#messages").hidden = false;
    $(".trust-card").hidden = false;
    renderList();
    const events = await world.drainSurface();
    if (events.some((e) => e.kind === "text")) {
      for (const m of Object.keys(world.logs)) {
        const log = sortedLog(m);
        const lastOut = [...log].reverse().find((e) => e.dir === "out");
        world.unread[m] = log.filter((e) => e.dir === "in" && e.state !== "read" && (!lastOut || e.ts > lastOut.ts)).length;
      }
    }
    await world.persist();
    renderList();
    restoreUI();
    await world.refreshMyDevices();
    $("#btn-new").addEventListener("click", sheetPeople);
    $("#btn-devices").addEventListener("click", sheetDevices);
    $("#btn-back").addEventListener("click", closeConversation);
    $("#btn-verify").addEventListener("click", () => openConv && sheetVerify(openConv));
    $("#btn-timer").addEventListener("click", () => openConv && sheetTimer(openConv));
    $("#scrim").addEventListener("click", closeSheet);
    $("#sheet-close").addEventListener("click", closeSheet);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeSheet();
        closeReactionBar();
      }
    });
    const input = $("#composer-input");
    input.addEventListener("input", () => autosize(input));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && matchMedia("(min-width: 761px)").matches) {
        e.preventDefault();
        sendCurrent();
      }
    });
    $("#composer").addEventListener("submit", (e) => {
      e.preventDefault();
      sendCurrent();
    });
    $("#btn-send").addEventListener("click", sendCurrent);
    $("#btn-search").addEventListener("click", () => {
      const bar = $("#search-bar");
      bar.hidden = !bar.hidden;
      if (!bar.hidden) $("#search-input").focus();
      else {
        searchState = { q: "", ids: [], idx: 0 };
        renderThread();
      }
    });
    $("#search-input").addEventListener("input", runSearch);
    $("#search-next").addEventListener("click", () => jumpToMatch(searchState.idx + 1));
    $("#search-prev").addEventListener("click", () => jumpToMatch(searchState.idx - 1));
    $("#search-close").addEventListener("click", () => {
      $("#search-bar").hidden = true;
      searchState = { q: "", ids: [], idx: 0 };
      renderThread();
    });
    $("#push-close").addEventListener("click", () => {
      $("#push-card").hidden = true;
    });
    $("#thread").addEventListener("scroll", () => saveUI(), { passive: true });
    $("#msg-list-scroll").addEventListener("scroll", () => saveUI(), { passive: true });
    addEventListener("beforeunload", saveUI);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) syncNow();
    });
    setInterval(async () => {
      await syncNow();
    }, 4e3);
    setInterval(() => {
      if (world.sweepExpired()) {
        renderList();
        if (openConv) renderThread();
      }
    }, 1e3);
  }
  async function boot() {
    const relay = new HttpRelay();
    const me = await relay.me();
    if (!me || me.id == null) {
      $("#messages").hidden = true;
      $("#msg-signedout").hidden = false;
      return "signedout";
    }
    const members = await relay.members();
    world = await World.restore(me, members);
    if (!world) {
      const outcome = await withSetupLock(async () => {
        const again = await World.restore(me, members);
        if (again) return { world: again };
        const fresh = new World(me, members);
        if (await fresh.hasRelayDevices()) return { join: fresh };
        await fresh.createFirstDevice();
        return { world: fresh };
      });
      if (outcome.join) {
        world = outcome.join;
        window.__msg = { world, syncNow };
        showSetup();
        await wireSetup();
        return "setup";
      }
      world = outcome.world;
    }
    window.__msg = { world, openConversation, closeConversation, syncNow };
    await startSurface();
    return "surface";
  }

  // live-app/main.js
  var started = false;
  var starting = null;
  function start() {
    if (started) return starting || Promise.resolve();
    starting = (async () => {
      try {
        const A = window.__jboAuth;
        if (A && A.ensure) {
          await Promise.race([
            A.ensure(),
            new Promise((r) => setTimeout(r, 6e3))
          ]);
        }
      } catch (e) {
      }
      const outcome = await boot();
      if (outcome !== "signedout") started = true;
      return outcome;
    })().catch((e) => {
      starting = null;
      const el = document.getElementById("msg-boot-error");
      if (el) {
        el.hidden = false;
        el.textContent = "Messages could not start: " + (e && e.message ? e.message : String(e));
      }
      throw e;
    });
    return starting;
  }
  window.__msgBoot = start;
  if (window.__msgAutoBoot) start();
})();
/*! Bundled license information:

@noble/curves/utils.js:
@noble/curves/abstract/modular.js:
@noble/curves/abstract/curve.js:
@noble/curves/abstract/edwards.js:
@noble/curves/abstract/montgomery.js:
@noble/curves/ed25519.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/post-quantum/utils.js:
@noble/post-quantum/ml-kem.js:
  (*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) *)

@noble/ciphers/utils.js:
  (*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) *)
*/
