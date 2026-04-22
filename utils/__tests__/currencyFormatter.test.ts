import { formatCurrency, formatNumber } from '../currencyFormatter';

describe('currencyFormatter utilities', () => {
  describe('formatCurrency', () => {
    it('should format USD correctly', () => {
      expect(formatCurrency(1234.56)).toBe('$1,234.56');
    });

    it('should format zero correctly', () => {
      expect(formatCurrency(0)).toBe('$0.00');
    });

    it('should format negative amounts correctly', () => {
      expect(formatCurrency(-500.25)).toBe('-$500.25');
    });

    it('should format large amounts with commas', () => {
      expect(formatCurrency(1000000)).toBe('$1,000,000.00');
    });

    it('should round to 2 decimal places', () => {
      expect(formatCurrency(10.999)).toBe('$11.00');
      expect(formatCurrency(10.001)).toBe('$10.00');
    });

    it('should add trailing zeros for whole numbers', () => {
      expect(formatCurrency(100)).toBe('$100.00');
    });

    it('should handle different currencies', () => {
      const formatted = formatCurrency(100, 'EUR');
      expect(formatted).toContain('100.00');
      // Note: Symbol may vary by environment (€ or EUR)
    });

    it('should return empty string for null', () => {
      expect(formatCurrency(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatCurrency(undefined)).toBe('');
    });

    it('should handle very small amounts', () => {
      expect(formatCurrency(0.01)).toBe('$0.01');
    });

    it('should handle fractional cents correctly', () => {
      expect(formatCurrency(10.999)).toBe('$11.00');
    });
  });

  describe('formatNumber', () => {
    it('should format number without currency symbol', () => {
      expect(formatNumber(1234.56)).toBe('1,234.56');
    });

    it('should format zero correctly', () => {
      expect(formatNumber(0)).toBe('0.00');
    });

    it('should format negative numbers correctly', () => {
      expect(formatNumber(-500.25)).toBe('-500.25');
    });

    it('should format large numbers with commas', () => {
      expect(formatNumber(1000000)).toBe('1,000,000.00');
    });

    it('should round to 2 decimal places', () => {
      expect(formatNumber(10.999)).toBe('11.00');
      expect(formatNumber(10.001)).toBe('10.00');
    });

    it('should add trailing zeros', () => {
      expect(formatNumber(100)).toBe('100.00');
    });

    it('should return empty string for null', () => {
      expect(formatNumber(null)).toBe('');
    });

    it('should return empty string for undefined', () => {
      expect(formatNumber(undefined)).toBe('');
    });

    it('should handle very small numbers', () => {
      expect(formatNumber(0.01)).toBe('0.01');
    });
  });
});

