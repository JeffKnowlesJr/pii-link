import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { createUserWithEmailAndPassword, updateProfile, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, increment } from 'firebase/firestore';
import { auth, db } from '../../firebase/firebase';
import { 
  Box, 
  Typography, 
  TextField, 
  Button, 
  Paper,
  Alert,
  CircularProgress,
  useTheme,
  alpha,
  Link as MuiLink,
  Stack,
  Divider
} from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import GoogleIcon from '@mui/icons-material/Google';

// Create a Google provider instance
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

const MAX_USERS = 8;

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [registrationClosed, setRegistrationClosed] = useState<boolean | null>(null);
  const [spotsRemaining, setSpotsRemaining] = useState<number | null>(null);
  const router = useRouter();
  const theme = useTheme();

  useEffect(() => {
    const checkLimit = async () => {
      try {
        const configSnap = await getDoc(doc(db, 'system', 'config'));
        const count = configSnap.exists() ? (configSnap.data()?.userCount ?? 0) : 0;
        setRegistrationClosed(count >= MAX_USERS);
        setSpotsRemaining(Math.max(0, MAX_USERS - count));
      } catch {
        setRegistrationClosed(false);
        setSpotsRemaining(null);
      }
    };
    checkLimit();
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (registrationClosed) return;
    setLoading(true);

    if (password.length < 6) {
      setError('Password should be at least 6 characters long.');
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      await updateProfile(user, { displayName: name });

      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        displayName: name,
        email: user.email,
        createdAt: new Date(),
        provider: "email"
      });

      await updateDoc(doc(db, 'system', 'config'), { userCount: increment(1) });

      setLoading(false);
      router.push('/');
    } catch (err: any) {
      console.error("Error during registration:", err);
      setError(err.message || 'Failed to create account. Please try again.');
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    if (registrationClosed) return;
    setGoogleLoading(true);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      
      const userDocRef = doc(db, 'users', user.uid);
      const existingDoc = await getDoc(userDocRef);
      const isNewUser = !existingDoc.exists();

      await setDoc(userDocRef, {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        createdAt: new Date(),
        lastLogin: new Date(),
        provider: 'google'
      }, { merge: true });

      if (isNewUser) {
        await updateDoc(doc(db, 'system', 'config'), { userCount: increment(1) });
      }

      router.push('/');
    } catch (err: any) {
      console.error("Error during Google sign-in:", err);
      setError(err.message || 'Failed to sign in with Google. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <Box
      sx={{
        background: theme.palette.mode === 'dark'
          ? `linear-gradient(to bottom right, ${theme.palette.background.default}, ${theme.palette.grey[900]})`
          : 'linear-gradient(to bottom right, #f8f9fa, #e0f7fa)',
        minHeight: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        p: 3,
      }}
    >
      <Box sx={{ 
        width: '100%',
        maxWidth: 450,
        display: 'flex',
        justifyContent: 'center',
      }}>
        <Paper
          elevation={2}
          sx={{
            borderRadius: 4,
            p: { xs: 3, sm: 5 },
            backdropFilter: 'blur(10px)',
            background: alpha(theme.palette.background.paper, 0.8),
            border: `1px solid ${alpha(theme.palette.secondary.main, 0.1)}`,
            width: '100%',
          }}
        >
          <Box sx={{ mb: 4, textAlign: 'center' }}>
            <Typography 
              variant="h4" 
              component="h1" 
              fontWeight={700} 
              gutterBottom
              sx={{
                background: `linear-gradient(135deg, ${theme.palette.secondary.main} 0%, ${theme.palette.secondary.dark} 100%)`,
                backgroundClip: 'text',
                textFillColor: 'transparent',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Join the Beta
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 420, mx: 'auto' }}>
              Pii.link is in early access &mdash; free for beta testers.{' '}
              {spotsRemaining !== null && spotsRemaining > 0 && (
                <strong>{spotsRemaining} spot{spotsRemaining !== 1 ? 's' : ''} remaining.</strong>
              )}
            </Typography>
          </Box>

          {registrationClosed === true && (
            <Alert severity="info" sx={{ mb: 3 }}>
              All beta spots are currently filled. Follow along at{' '}
              <MuiLink href="https://jkjrdev.com" target="_blank" rel="noopener">jkjrdev.com</MuiLink>
              {' '}for updates on when more seats open up.
            </Alert>
          )}

          <Paper variant="outlined" sx={{ p: 2, mb: 3, borderRadius: 2, bgcolor: alpha(theme.palette.primary.main, 0.02) }}>
            <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.secondary' }}>
              What you get (free during beta):
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
              - Track time across projects and clients<br/>
              - Manage clients and projects<br/>
              - Track and categorize expenses<br/>
              - Instant access &mdash; no waitlist
            </Typography>
          </Paper>

          {/* Google Sign-Up Button */}
          <Button
            variant="outlined"
            fullWidth
            disabled={googleLoading || registrationClosed === true}
            size="large"
            startIcon={googleLoading ? <CircularProgress size={20} color="inherit" /> : <GoogleIcon />}
            onClick={handleGoogleSignIn}
            sx={{
              py: 1.5,
              mb: 3,
              fontWeight: 600,
              borderRadius: '50px',
              borderColor: theme.palette.primary.main,
              color: theme.palette.primary.main,
              borderWidth: 2,
              '&:hover': {
                borderWidth: 2,
                backgroundColor: alpha(theme.palette.primary.main, 0.06),
              },
            }}
          >
            {googleLoading ? 'Signing In...' : 'Continue with Google'}
          </Button>

          <Box sx={{ display: 'flex', alignItems: 'center', my: 3 }}>
            <Divider sx={{ flexGrow: 1 }} />
            <Typography variant="body2" color="text.secondary" sx={{ px: 2 }}>or</Typography>
            <Divider sx={{ flexGrow: 1 }} />
          </Box>

          <form onSubmit={handleSubmit}>
            <Stack spacing={2}>
              <TextField
                label="Full Name"
                variant="outlined"
                fullWidth
                id="name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              
              <TextField
                label="Email Address"
                variant="outlined"
                fullWidth
                type="email"
                id="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              
              <TextField
                label="Password"
                variant="outlined"
                fullWidth
                type="password"
                id="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                helperText="Password must be at least 6 characters long"
              />
            </Stack>
            
            {error && (
              <Alert severity="error" sx={{ mt: 3, mb: 2 }}>
                {error}
              </Alert>
            )}
            
            <Box sx={{ mt: 3 }}>
              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={loading || registrationClosed === true}
                size="large"
                startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <PersonAddIcon />}
                sx={{
                  py: 1.5,
                  fontWeight: 600,
                  borderRadius: '50px',
                  background: `linear-gradient(90deg, ${theme.palette.secondary.main} 0%, ${theme.palette.secondary.dark} 100%)`,
                  boxShadow: `0 8px 25px ${alpha(theme.palette.secondary.main, 0.35)}`,
                  '&:hover': {
                    boxShadow: `0 10px 30px ${alpha(theme.palette.secondary.main, 0.45)}`,
                    transform: 'translateY(-3px)',
                  },
                  transition: 'all 0.3s ease-in-out',
                }}
              >
                {loading ? 'Creating Account...' : 'Create Account with Email'}
              </Button>
            </Box>
          </form>

          <Box sx={{ mt: 4, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Already have an account?{' '}
              <MuiLink 
                component={Link} 
                href="/auth/login"
                sx={{ 
                  fontWeight: 600, 
                  color: theme.palette.secondary.main,
                  textDecoration: 'none',
                  '&:hover': {
                    textDecoration: 'underline',
                  }
                }}
              >
                Sign in
              </MuiLink>
            </Typography>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
