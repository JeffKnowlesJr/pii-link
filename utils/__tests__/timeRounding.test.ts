import {
  roundTimeToInterval,
  roundTimeArray,
  getRoundingDifference,
  formatRoundingSettings,
  type RoundingDirection,
} from '../timeRounding';

describe('timeRounding utilities', () => {
  describe('roundTimeToInterval', () => {
    describe('15-minute intervals', () => {
      describe('nearest rounding', () => {
        it('should round 1h 7m (1.117h) down to 1h 0m', () => {
          expect(roundTimeToInterval(1.117, 15, 'nearest')).toBeCloseTo(1.0, 2);
        });

        it('should round 1h 8m (1.133h) up to 1h 15m', () => {
          expect(roundTimeToInterval(1.133, 15, 'nearest')).toBeCloseTo(1.25, 2);
        });

        it('should round 1h 22m (1.367h) down to 1h 15m', () => {
          expect(roundTimeToInterval(1.367, 15, 'nearest')).toBeCloseTo(1.25, 2);
        });

        it('should round 1h 23m (1.383h) up to 1h 30m', () => {
          expect(roundTimeToInterval(1.383, 15, 'nearest')).toBeCloseTo(1.5, 2);
        });

        it('should round exactly 1h 15m to 1h 15m', () => {
          expect(roundTimeToInterval(1.25, 15, 'nearest')).toBe(1.25);
        });
      });

      describe('up rounding', () => {
        it('should round 1h 1m (1.017h) up to 1h 15m', () => {
          expect(roundTimeToInterval(1.017, 15, 'up')).toBeCloseTo(1.25, 2);
        });

        it('should round 1h 16m (1.267h) up to 1h 30m', () => {
          expect(roundTimeToInterval(1.267, 15, 'up')).toBeCloseTo(1.5, 2);
        });

        it('should not change exactly 1h 15m', () => {
          expect(roundTimeToInterval(1.25, 15, 'up')).toBe(1.25);
        });

        it('should round 0h 5m up to 0h 15m', () => {
          expect(roundTimeToInterval(0.083, 15, 'up')).toBeCloseTo(0.25, 2);
        });
      });

      describe('down rounding', () => {
        it('should round 1h 14m (1.233h) down to 1h 0m', () => {
          expect(roundTimeToInterval(1.233, 15, 'down')).toBeCloseTo(1.0, 2);
        });

        it('should round 1h 29m (1.483h) down to 1h 15m', () => {
          expect(roundTimeToInterval(1.483, 15, 'down')).toBeCloseTo(1.25, 2);
        });

        it('should not change exactly 1h 15m', () => {
          expect(roundTimeToInterval(1.25, 15, 'down')).toBe(1.25);
        });

        it('should round 0h 14m down to 0h 0m', () => {
          expect(roundTimeToInterval(0.233, 15, 'down')).toBe(0);
        });
      });
    });

    describe('30-minute intervals', () => {
      it('should round 1h 10m to nearest 30 min (1h 0m)', () => {
        expect(roundTimeToInterval(1.167, 30, 'nearest')).toBeCloseTo(1.0, 2);
      });

      it('should round 1h 20m to nearest 30 min (1h 30m)', () => {
        expect(roundTimeToInterval(1.333, 30, 'nearest')).toBeCloseTo(1.5, 2);
      });

      it('should round up 1h 5m to 1h 30m', () => {
        expect(roundTimeToInterval(1.083, 30, 'up')).toBeCloseTo(1.5, 2);
      });

      it('should round down 1h 25m to 1h 0m', () => {
        expect(roundTimeToInterval(1.417, 30, 'down')).toBeCloseTo(1.0, 2);
      });
    });

    describe('60-minute (1 hour) intervals', () => {
      it('should round 1h 29m to nearest hour (1h)', () => {
        expect(roundTimeToInterval(1.483, 60, 'nearest')).toBeCloseTo(1.0, 2);
      });

      it('should round 1h 31m to nearest hour (2h)', () => {
        expect(roundTimeToInterval(1.517, 60, 'nearest')).toBeCloseTo(2.0, 2);
      });

      it('should round up 0h 15m to 1h', () => {
        expect(roundTimeToInterval(0.25, 60, 'up')).toBeCloseTo(1.0, 2);
      });

      it('should round down 1h 45m to 1h', () => {
        expect(roundTimeToInterval(1.75, 60, 'down')).toBeCloseTo(1.0, 2);
      });
    });

    describe('edge cases', () => {
      it('should handle zero hours', () => {
        expect(roundTimeToInterval(0, 15, 'nearest')).toBe(0);
        expect(roundTimeToInterval(0, 15, 'up')).toBe(0);
        expect(roundTimeToInterval(0, 15, 'down')).toBe(0);
      });

      it('should handle very small durations', () => {
        // 1 minute = 0.0167 hours
        // With nearest rounding, enforces minimum of 1 interval for non-zero time
        expect(roundTimeToInterval(0.0167, 15, 'nearest')).toBeCloseTo(0.25, 2);
        expect(roundTimeToInterval(0.0167, 15, 'up')).toBeCloseTo(0.25, 2);
        expect(roundTimeToInterval(0.0167, 15, 'down')).toBe(0);
      });

      it('should handle large durations', () => {
        // 40 hours
        expect(roundTimeToInterval(40, 15, 'nearest')).toBe(40);
        expect(roundTimeToInterval(40.1, 15, 'up')).toBeCloseTo(40.25, 2);
        expect(roundTimeToInterval(40.9, 15, 'down')).toBeCloseTo(40.75, 2);
      });

      it('should handle negative hours (treat as 0)', () => {
        expect(roundTimeToInterval(-1, 15, 'nearest')).toBe(0);
      });

      it('should enforce minimum of 1 interval for non-zero time (up/nearest)', () => {
        // 1 minute should round up to 15 min, not 0
        expect(roundTimeToInterval(0.0167, 15, 'up')).toBeCloseTo(0.25, 2);
        // But with 'down', it can round to 0
        expect(roundTimeToInterval(0.0167, 15, 'down')).toBe(0);
      });
    });
  });

  describe('roundTimeArray', () => {
    it('should round multiple durations', () => {
      const durations = [1.13, 1.38, 2.48]; // 1h 8m, 1h 23m, 2h 29m
      const rounded = roundTimeArray(durations, 15, 'nearest');
      
      expect(rounded[0]).toBeCloseTo(1.25, 2); // -> 1h 15m
      expect(rounded[1]).toBeCloseTo(1.5, 2);  // -> 1h 30m
      expect(rounded[2]).toBeCloseTo(2.5, 2);  // -> 2h 30m
    });

    it('should handle empty array', () => {
      expect(roundTimeArray([], 15, 'nearest')).toEqual([]);
    });
  });

  describe('getRoundingDifference', () => {
    it('should calculate positive difference (rounding up)', () => {
      // 1h 8m -> 1h 15m = +7 minutes = +0.117 hours
      const diff = getRoundingDifference(1.133, 15, 'nearest');
      expect(diff).toBeCloseTo(0.117, 2);
    });

    it('should calculate negative difference (rounding down)', () => {
      // 1h 22m -> 1h 15m = -7 minutes = -0.117 hours
      const diff = getRoundingDifference(1.367, 15, 'nearest');
      expect(diff).toBeCloseTo(-0.117, 2);
    });

    it('should return 0 for exact intervals', () => {
      expect(getRoundingDifference(1.25, 15, 'nearest')).toBe(0);
    });

    it('should always return positive difference for "up" rounding', () => {
      const diff = getRoundingDifference(1.133, 15, 'up');
      expect(diff).toBeGreaterThanOrEqual(0);
    });

    it('should always return non-positive difference for "down" rounding', () => {
      const diff = getRoundingDifference(1.367, 15, 'down');
      expect(diff).toBeLessThanOrEqual(0);
    });
  });

  describe('formatRoundingSettings', () => {
    it('should format nearest rounding', () => {
      expect(formatRoundingSettings(15, 'nearest')).toBe('Rounded nearest 15-minute intervals');
    });

    it('should format up rounding', () => {
      expect(formatRoundingSettings(15, 'up')).toBe('Rounded always up to 15-minute intervals');
    });

    it('should format down rounding', () => {
      expect(formatRoundingSettings(30, 'down')).toBe('Rounded always down to 30-minute intervals');
    });

    it('should handle 60-minute intervals', () => {
      expect(formatRoundingSettings(60, 'nearest')).toBe('Rounded nearest 60-minute intervals');
    });
  });
});

