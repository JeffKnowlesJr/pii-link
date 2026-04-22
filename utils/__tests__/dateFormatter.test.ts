import { formatDate, formatDateTime, formatTime, formatDuration } from '../dateFormatter';

describe('dateFormatter utilities', () => {
  describe('formatDate', () => {
    it('should format Date object correctly', () => {
      const date = new Date('2023-10-15T14:30:00Z');
      const formatted = formatDate(date);
      expect(formatted).toMatch(/Oct 1[45], 2023/); // Account for timezone differences
    });

    it('should format ISO string correctly', () => {
      const formatted = formatDate('2023-10-15T14:30:00Z');
      expect(formatted).toMatch(/Oct 1[45], 2023/);
    });

    it('should format timestamp correctly', () => {
      const timestamp = new Date('2023-10-15').getTime();
      const formatted = formatDate(timestamp);
      expect(formatted).toMatch(/Oct 1[45], 2023/);
    });

    it('should return empty string for null', () => {
      expect(formatDate(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatDate(undefined)).toBe('');
    });

    it('should return empty string for invalid date', () => {
      expect(formatDate('invalid-date')).toBe('');
    });
  });

  describe('formatDateTime', () => {
    it('should format Date object with time', () => {
      const date = new Date('2023-10-15T14:30:00Z');
      const formatted = formatDateTime(date);
      expect(formatted).toMatch(/Oct 1[45], 2023/);
      expect(formatted).toMatch(/[0-9]+:[0-9]{2} (AM|PM)/);
    });

    it('should format ISO string with time', () => {
      const formatted = formatDateTime('2023-10-15T14:30:00Z');
      expect(formatted).toMatch(/Oct 1[45], 2023/);
      expect(formatted).toMatch(/[0-9]+:[0-9]{2} (AM|PM)/);
    });

    it('should return empty string for null', () => {
      expect(formatDateTime(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatDateTime(undefined)).toBe('');
    });

    it('should return empty string for invalid date', () => {
      expect(formatDateTime('not-a-date')).toBe('');
    });
  });

  describe('formatTime', () => {
    it('should format time from Date object', () => {
      const date = new Date('2023-10-15T14:30:00Z');
      const formatted = formatTime(date);
      expect(formatted).toMatch(/[0-9]+:[0-9]{2} (AM|PM)/);
    });

    it('should format time from ISO string', () => {
      const formatted = formatTime('2023-10-15T09:15:00Z');
      expect(formatted).toMatch(/[0-9]+:[0-9]{2} (AM|PM)/);
    });

    it('should return empty string for null', () => {
      expect(formatTime(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatTime(undefined)).toBe('');
    });

    it('should return empty string for invalid date', () => {
      expect(formatTime('invalid')).toBe('');
    });
  });

  describe('formatDuration', () => {
    it('should format whole hours', () => {
      expect(formatDuration(3)).toBe('3h');
    });

    it('should format hours with minutes', () => {
      expect(formatDuration(2.5)).toBe('2h 30m');
    });

    it('should format fractional hours correctly', () => {
      expect(formatDuration(1.75)).toBe('1h 45m');
    });

    it('should format minutes only when less than an hour', () => {
      expect(formatDuration(0.5)).toBe('30m');
      expect(formatDuration(0.25)).toBe('15m');
    });

    it('should handle zero hours', () => {
      expect(formatDuration(0)).toBe('0m');
    });

    it('should handle very small durations', () => {
      const formatted = formatDuration(0.1);
      expect(formatted).toMatch(/[0-9]+m/);
    });

    it('should handle large durations', () => {
      expect(formatDuration(40)).toBe('40h');
    });

    it('should round minutes appropriately', () => {
      // 2.49 hours = 2h 29.4m, should round to 29m
      expect(formatDuration(2.49)).toBe('2h 29m');
      // 2.51 hours = 2h 30.6m, should round to 31m
      expect(formatDuration(2.51)).toBe('2h 31m');
    });

    it('should return empty string for null', () => {
      expect(formatDuration(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatDuration(undefined)).toBe('');
    });
  });
});

