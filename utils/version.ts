/**
 * Version utility for extracting build information
 * 
 * This utility extracts the Git commit hash from environment variables
 * that are set during the build process. This allows us to display
 * the current build version in the footer for deployed sites.
 */

export const getBuildVersion = (): string => {
  // Try to get the commit hash from environment variables
  // These are typically set by CI/CD systems or build scripts
  const commitHash = process.env.NEXT_PUBLIC_COMMIT_HASH || 
                    process.env.VERCEL_GIT_COMMIT_SHA || 
                    process.env.GIT_COMMIT_HASH ||
                    process.env.BUILD_ID;
  
  if (commitHash) {
    // Return first 7 characters of commit hash (standard short hash)
    return commitHash.substring(0, 7);
  }
  
  // Fallback for development or when no commit hash is available
  return 'dev';
};

export const getFullBuildInfo = (): string => {
  const version = getBuildVersion();
  const timestamp = process.env.NEXT_PUBLIC_BUILD_TIME || 
                   new Date().toISOString().split('T')[0];
  
  return `${version} (${timestamp})`;
};

export const getGitSha = (): string => {
  // Try to get the commit hash from environment variables
  // These are typically set by CI/CD systems or build scripts
  const commitHash = process.env.NEXT_PUBLIC_COMMIT_HASH || 
                    process.env.VERCEL_GIT_COMMIT_SHA || 
                    process.env.GIT_COMMIT_HASH ||
                    process.env.BUILD_ID;
  
  if (commitHash) {
    return commitHash;
  }
  
  // Fallback for development or when no commit hash is available
  return 'dev';
};

export const getShortGitSha = (): string => {
  // Try to get the short commit hash directly from environment variables
  const shortSha = process.env.NEXT_PUBLIC_SHORT_COMMIT_HASH;
  if (shortSha) {
    return shortSha;
  }
  
  // Fallback to calculating from full SHA
  const fullSha = getGitSha();
  if (fullSha === 'dev') {
    return 'dev';
  }
  return fullSha.substring(0, 7);
};

export const getBranch = (): string => {
  return process.env.NEXT_PUBLIC_BRANCH || 'unknown';
};

export const getBuildTime = (): string => {
  return process.env.NEXT_PUBLIC_BUILD_TIME || new Date().toISOString();
};
