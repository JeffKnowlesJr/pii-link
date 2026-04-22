import React, { useState } from 'react';
import {
  Fab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Box,
  Typography,
  Alert,
  CircularProgress,
  Tooltip,
} from '@mui/material';
import FeedbackIcon from '@mui/icons-material/Feedback';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { useAuth } from '../../contexts/AuthContext';
import { addFeedback, FeedbackCategory } from '../../firebase/services/feedbackService';

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: 'Bug report' },
  { value: 'feature', label: 'Feature request' },
  { value: 'general', label: 'General feedback' },
];

export const FeedbackWidget: React.FC = () => {
  const { currentUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpen = () => {
    setOpen(true);
    setSubmitted(false);
    setError(null);
    setMessage('');
    setCategory('general');
  };

  const handleClose = () => {
    setOpen(false);
    setSubmitting(false);
  };

  const handleSubmit = async () => {
    if (!currentUser || !message.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await addFeedback(message, category, currentUser);
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentUser) return null;

  return (
    <>
      <Tooltip title="Send feedback" placement="right">
        <Fab
          size="small"
          color="primary"
          onClick={handleOpen}
          sx={{
          position: 'fixed',
          bottom: 24,
          left: 24,
          zIndex: 1200,
            opacity: 0.85,
            '&:hover': { opacity: 1 },
          }}
          aria-label="Send feedback"
        >
          <FeedbackIcon fontSize="small" />
        </Fab>
      </Tooltip>

      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle>Send Feedback</DialogTitle>
        <DialogContent>
          {submitted ? (
            <Box sx={{ textAlign: 'center', py: 3 }}>
              <CheckCircleOutlineIcon color="success" sx={{ fontSize: 56, mb: 2 }} />
              <Typography variant="h6" gutterBottom>Thanks for your feedback!</Typography>
              <Typography color="text.secondary">
                Your message has been received. We read every submission.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, mt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              <TextField
                select
                label="Category"
                value={category}
                onChange={e => setCategory(e.target.value as FeedbackCategory)}
                fullWidth
                size="small"
              >
                {CATEGORIES.map(c => (
                  <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Your message"
                value={message}
                onChange={e => setMessage(e.target.value)}
                multiline
                rows={5}
                fullWidth
                placeholder="Describe the issue, idea, or anything else on your mind…"
                autoFocus
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {submitted ? (
            <Button variant="contained" onClick={handleClose}>Close</Button>
          ) : (
            <>
              <Button onClick={handleClose} disabled={submitting}>Cancel</Button>
              <Button
                variant="contained"
                onClick={handleSubmit}
                disabled={submitting || !message.trim()}
                startIcon={submitting ? <CircularProgress size={16} /> : undefined}
              >
                {submitting ? 'Sending…' : 'Send feedback'}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
};
