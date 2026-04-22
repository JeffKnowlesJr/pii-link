/**
 * Utility functions for formatting currency values consistently throughout the application
 */

/**
 * Format a number as a currency value
 * @param amount The amount to format
 * @param currency The currency code (default: USD)
 * @returns Formatted currency string (e.g., "$1,234.56")
 */
export const formatCurrency = (
  amount: number | undefined | null, 
  currency: string = 'USD'
): string => {
  if (amount === undefined || amount === null) return '';
  
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
};

/**
 * Format a number as a currency value without the currency symbol
 * @param amount The amount to format
 * @returns Formatted number string (e.g., "1,234.56")
 */
export const formatNumber = (amount: number | undefined | null): string => {
  if (amount === undefined || amount === null) return '';
  
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
}; 