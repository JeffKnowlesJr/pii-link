/**
 * Utility functions for formatting dates consistently throughout the application
 */

/**
 * Format a date for display in tables and lists
 * @param dateValue The date to format (Date object, ISO string, or timestamp)
 * @returns Formatted date string (e.g., "Oct 15, 2023")
 */
export const formatDate = (dateValue: Date | string | number | undefined | null): string => {
  if (!dateValue) return '';
  
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  
  // Check if date is valid
  if (isNaN(date.getTime())) return '';
  
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

/**
 * Format a date with time for detailed views
 * @param dateValue The date to format (Date object, ISO string, or timestamp)
 * @returns Formatted date and time string (e.g., "Oct 15, 2023, 2:30 PM")
 */
export const formatDateTime = (dateValue: Date | string | number | undefined | null): string => {
  if (!dateValue) return '';
  
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  
  // Check if date is valid
  if (isNaN(date.getTime())) return '';
  
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

/**
 * Format a time value only (for timesheet entries)
 * @param dateValue The date to format (Date object, ISO string, or timestamp)
 * @returns Formatted time string (e.g., "2:30 PM")
 */
export const formatTime = (dateValue: Date | string | number | undefined | null): string => {
  if (!dateValue) return '';
  
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  
  // Check if date is valid
  if (isNaN(date.getTime())) return '';
  
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
};

/**
 * Format a number of elapsed seconds as HH:MM:SS (for timer displays)
 * @param seconds Total elapsed seconds
 * @returns Formatted string (e.g., "01:23:45")
 */
export const formatElapsedSeconds = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Format a duration in hours (for timesheet duration)
 * @param hours The duration in hours (can be decimal)
 * @returns Formatted duration string (e.g., "2h 30m" for 2.5 hours)
 */
export const formatDuration = (hours: number | undefined | null): string => {
  if (hours === undefined || hours === null) return '';
  
  const wholeHours = Math.floor(hours);
  const minutes = Math.round((hours - wholeHours) * 60);
  
  if (wholeHours === 0) {
    return `${minutes}m`;
  } else if (minutes === 0) {
    return `${wholeHours}h`;
  } else {
    return `${wholeHours}h ${minutes}m`;
  }
}; 