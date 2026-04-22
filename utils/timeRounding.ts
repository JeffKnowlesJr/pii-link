/**
 * Time rounding utilities for reports and invoices
 * 
 * IMPORTANT: These functions are for DISPLAY/REPORTING ONLY.
 * Actual tracked time is NEVER modified in the database.
 */

export type RoundingDirection = 'nearest' | 'up' | 'down';

/**
 * Round hours to the nearest interval
 * @param hours Duration in hours (can be decimal)
 * @param intervalMinutes Rounding interval (15, 30, or 60 minutes)
 * @param direction Rounding direction ('nearest', 'up', or 'down')
 * @returns Rounded hours
 * 
 * @example
 * roundTimeToInterval(1.13, 15, 'nearest') // 1.25 (1h 15m)
 * roundTimeToInterval(1.13, 15, 'up')      // 1.25 (1h 15m)
 * roundTimeToInterval(1.13, 15, 'down')    // 1.00 (1h 0m)
 */
export function roundTimeToInterval(
  hours: number,
  intervalMinutes: number = 15,
  direction: RoundingDirection = 'nearest'
): number {
  if (hours < 0) return 0;
  
  const intervalHours = intervalMinutes / 60;
  
  let rounded: number;
  switch (direction) {
    case 'up':
      rounded = Math.ceil(hours / intervalHours) * intervalHours;
      break;
    case 'down':
      rounded = Math.floor(hours / intervalHours) * intervalHours;
      break;
    case 'nearest':
    default:
      rounded = Math.round(hours / intervalHours) * intervalHours;
      break;
  }
  
  // Ensure minimum of 1 interval if hours > 0
  if (hours > 0 && rounded === 0 && direction !== 'down') {
    return intervalHours;
  }
  
  return rounded;
}

/**
 * Apply time rounding to an array of durations
 * Useful for batch processing in reports
 */
export function roundTimeArray(
  durations: number[],
  intervalMinutes: number = 15,
  direction: RoundingDirection = 'nearest'
): number[] {
  return durations.map(hours => roundTimeToInterval(hours, intervalMinutes, direction));
}

/**
 * Calculate the difference between actual and rounded time
 * Useful for showing rounding impact in reports
 */
export function getRoundingDifference(
  actualHours: number,
  intervalMinutes: number = 15,
  direction: RoundingDirection = 'nearest'
): number {
  const rounded = roundTimeToInterval(actualHours, intervalMinutes, direction);
  return rounded - actualHours;
}

/**
 * Format rounding settings as a human-readable string
 */
export function formatRoundingSettings(
  intervalMinutes: number,
  direction: RoundingDirection
): string {
  const directionText = {
    nearest: 'nearest',
    up: 'always up to',
    down: 'always down to'
  }[direction];
  
  return `Rounded ${directionText} ${intervalMinutes}-minute intervals`;
}

