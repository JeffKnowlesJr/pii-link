import React from 'react';
import {
  Box,
  TextField,
  Typography,
  IconButton,
  Button,
  Chip
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';

export interface SegmentEditorProps {
  segments: Array<{ start: string; end: string }>;
  onSegmentChange: (index: number, field: 'start' | 'end', value: string) => void;
  onAddSegment: () => void;
  onRemoveSegment: (index: number) => void;
}

export const SegmentEditor: React.FC<SegmentEditorProps> = ({
  segments,
  onSegmentChange,
  onAddSegment,
  onRemoveSegment
}) => {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="subtitle2" color="text.secondary">
        Time segments (edit any segment)
      </Typography>
      {segments.map((seg, index) => (
        <Box
          key={index}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
            p: 1.5,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1
          }}
        >
          <Chip size="small" label={`Segment ${index + 1}`} color="primary" variant="outlined" />
          <TextField
            label="Start"
            type="time"
            size="small"
            value={seg.start}
            onChange={(e) => onSegmentChange(index, 'start', e.target.value)}
            InputLabelProps={{ shrink: true }}
            variant="outlined"
            sx={{ width: 120 }}
          />
          <TextField
            label="End"
            type="time"
            size="small"
            value={seg.end}
            onChange={(e) => onSegmentChange(index, 'end', e.target.value)}
            InputLabelProps={{ shrink: true }}
            variant="outlined"
            sx={{ width: 120 }}
          />
          {segments.length > 1 && (
            <IconButton
              size="small"
              onClick={() => onRemoveSegment(index)}
              aria-label="Remove segment"
              color="error"
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      ))}
      <Button variant="outlined" size="small" onClick={onAddSegment}>
        Add segment
      </Button>
    </Box>
  );
};
