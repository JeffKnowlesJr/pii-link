import React from 'react'
import { Box, BoxProps } from '@mui/material'

type AppContainerProps = BoxProps

/**
 * AppContainer Component
 *
 * Full-width content wrapper that provides consistent responsive padding
 * throughout the application. Content fills 100% of the viewport width;
 * the padding scale keeps content away from screen edges at all sizes.
 *
 * Padding scale (horizontal): xs:2 (16px), sm:3 (24px), md:4 (32px), lg:5 (40px)
 * Vertical padding: py:4 (32px) on all pages
 *
 * See docs/DESIGN-SYSTEM.md for layout conventions.
 */
const AppContainer: React.FC<AppContainerProps> = ({ children, sx, ...props }) => {
  return (
    <Box
      sx={{
        width: '100%',
        px: { xs: 2, sm: 3, md: 4, lg: 5 },
        py: 4,
        ...sx,
      }}
      {...props}
    >
      {children}
    </Box>
  )
}

export { AppContainer }
export default AppContainer
