import React from 'react';
import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateAuthProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  RefreshCw,
  X,
} from 'lucide-react';
import { trackEvent, trackPageView } from '../lib/analytics';
import { auth, googleProvider } from '../lib/firebase';
import { checkUsernameAvailable, claimUsernameAndCreateProfile } from '../lib/orbitApi';
import {
  evaluatePasswordStrength,
  formatReadableError,
  isValidEmail,
  isValidUsername,
  normalizeUsername,
  ORBIT_DOMAIN,
} from '../lib/validation';
import { OrbitLogoMark } from './OrbitBrand';

interface AuthScreenProps {
  unverifiedUser: FirebaseUser | null;
  onVerifiedRefresh: () => Promise<boolean>;
  onContinueAsGuest?: () => void;
}

type AuthMode = 'signin' | 'register' | 'reset';

export function AuthScreen({ unverifiedUser, onVerifiedRefresh, onContinueAsGuest }: AuthScreenProps) {
  const [mode, setMode] = React.useState<AuthMode>('signin');
  const [fullName, setFullName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [usernameStatus, setUsernameStatus] = React.useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [infoMessage, setInfoMessage] = React.useState('');
  const [showProviderSetupTip, setShowProviderSetupTip] = React.useState(false);
  const [heroImgFailed, setHeroImgFailed] = React.useState(false);

  const passwordStrength = evaluatePasswordStrength(password);

  // Debounced live username availability check
  React.useEffect(() => {
    if (mode !== 'register') return;
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsername(normalized)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      void checkUsernameAvailable(normalized)
        .then((avail) => setUsernameStatus(avail ? 'available' : 'taken'))
        .catch(() => setUsernameStatus('idle'));
    }, 350);
    return () => clearTimeout(timer);
  }, [username, mode]);

  // Auto-check email verification when user returns to this tab
  React.useEffect(() => {
    if (!unverifiedUser) return;
    const checkNow = () => {
      void onVerifiedRefresh().catch(() => {});
    };
    window.addEventListener('focus', checkNow);
    const interval = setInterval(checkNow, 5000);
    return () => {
      window.removeEventListener('focus', checkNow);
      clearInterval(interval);
    };
  }, [unverifiedUser, onVerifiedRefresh]);

  React.useEffect(() => {
    if (unverifiedUser) {
      trackPageView('/auth/verify-email', 'ORBIT — Verify email');
    } else if (mode === 'register') {
      trackPageView('/auth/register', 'ORBIT — Create account');
    } else if (mode === 'reset') {
      trackPageView('/auth/reset-password', 'ORBIT — Reset password');
    } else {
      trackPageView('/auth/signin', 'ORBIT — Sign in');
    }
  }, [mode, unverifiedUser]);

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoMessage('');
    setShowProviderSetupTip(false);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const isNew = getAdditionalUserInfo(cred)?.isNewUser;
      trackEvent(isNew ? 'sign_up' : 'login', { method: 'google' });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User dismissed popup
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(`Domain "${window.location.hostname}" is not authorized yet in Firebase Console → Authentication → Settings → Authorized domains.`);
      } else {
        setError(formatReadableError(err, 'Google sign-in failed.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSignIn = async () => {
    setError('');
    setInfoMessage('');
    setShowProviderSetupTip(false);
    setLoading(true);
    try {
      await signInAnonymously(auth).catch(() => {});
      trackEvent('login', { method: 'guest' });
    } catch {
      // ignore
    } finally {
      setLoading(false);
      if (onContinueAsGuest) {
        onContinueAsGuest();
      } else {
        localStorage.setItem('orbit_guest_mode', '1');
        window.location.reload();
      }
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setShowProviderSetupTip(false);

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      trackEvent('login', { method: 'password' });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found' ||
        code === 'auth/admin-restricted-operation' ||
        msg.includes('PASSWORD_LOGIN_DISABLED')
      ) {
        setShowProviderSetupTip(true);
        setError('Email/Password sign-in is not enabled yet in Firebase Authentication.');
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Incorrect email or password.');
      } else {
        setError(formatReadableError(err, 'Sign-in failed.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setShowProviderSetupTip(false);

    const trimmedName = fullName.trim();
    const normalizedHandle = normalizeUsername(username);

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidUsername(normalizedHandle)) {
      setError('Username must be 3–30 characters using lowercase letters, numbers, or underscores.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!passwordStrength.valid) {
      setError('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      let available = true;
      try {
        available = await checkUsernameAvailable(normalizedHandle);
      } catch {
        // Atomic check will still run on profile creation once authenticated
        available = true;
      }
      if (!available) {
        setError('That username is already taken. Please choose another.');
        setLoading(false);
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      trackEvent('sign_up', { method: 'password' });

      localStorage.setItem(
        `orbit_pending_reg_${cred.user.uid}`,
        JSON.stringify({ displayName: trimmedName, username: normalizedHandle, email: email.trim() })
      );

      await updateAuthProfile(cred.user, { displayName: trimmedName }).catch(() => {});

      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
        await claimUsernameAndCreateProfile({
          uid: cred.user.uid,
          email: email.trim(),
          displayName: trimmedName,
          username: normalizedHandle,
          profileCompleted: false,
        });
      } else {
        try {
          await sendEmailVerification(cred.user);
        } catch (verifyErr) {
          const vCode = (verifyErr as { code?: string })?.code || '';
          if (vCode === 'auth/too-many-requests') {
            setInfoMessage('Your account was created. Please wait a moment and click "Resend verification email" if you did not receive the link.');
          }
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found' ||
        code === 'auth/admin-restricted-operation'
      ) {
        setShowProviderSetupTip(true);
        setError('Email/Password registration is not enabled yet in the Firebase Console.');
      } else if (code === 'auth/email-already-in-use') {
        setError('An account with this email already exists. Try signing in instead.');
      } else if (code === 'auth/weak-password') {
        setError('Please choose a stronger password (at least 8 characters with upper, lower, and numbers).');
      } else if (code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a moment and try again.');
      } else {
        setError(formatReadableError(err, 'Registration failed. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMessage('Password recovery instructions have been sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setLoading(true);
    setError('');
    setInfoMessage('');
    try {
      await sendEmailVerification(unverifiedUser);
      setInfoMessage('Verification link sent. Check your inbox and click the link, then continue.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    setLoading(true);
    setError('');
    setInfoMessage('');
    try {
      const ok = await onVerifiedRefresh();
      if (!ok) {
        setError('Your email is not verified yet. Please click the verification link in your inbox (or spam folder), then try again.');
      }
    } catch (err) {
      setError(formatReadableError(err, 'Verification check failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] flex flex-col lg:flex-row">
      {/* Left Brand & Editorial Showcase */}
      <div className="lg:w-1/2 bg-[#FDF5F6] border-b lg:border-b-0 lg:border-r border-[#EDE1E3] p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-3">
              <OrbitLogoMark size={34} />
              <span className="font-display text-2xl font-bold tracking-tight text-[#1B1718]">ORBIT</span>
            </div>
            <span className="text-xs font-medium text-[#6E6265]">{ORBIT_DOMAIN}</span>
          </div>
          <p className="mt-8 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#1B1718] leading-[1.15] text-balance max-w-lg">
            Your world. Your people. Your universe.
          </p>
          <p className="mt-4 text-base text-[#6E6265] max-w-md leading-relaxed">
            Every person has their own Orbit. Connect with people you care about, join Gravity Circles built around shared interests, and share real moments without noise.
          </p>
        </div>

        <div className="my-8 lg:my-10">
          {!heroImgFailed ? (
            <div className="rounded-2xl overflow-hidden border border-[#EDE1E3] bg-white shadow-[0_4px_20px_-6px_rgba(38,22,26,0.08)]">
              <img
                src="/src/assets/images/orbit_welcome_hero_1796900557382.jpg"
                alt="ORBIT concentric orbital connections illustration"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-56 sm:h-72 object-cover"
              />
            </div>
          ) : (
            <div className="h-56 rounded-2xl border border-[#EDE1E3] bg-white flex items-center justify-center">
              <OrbitLogoMark size={64} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#EDE1E3]">
          <div>
            <p className="font-display text-sm font-semibold text-[#1B1718]">My Orbit</p>
            <p className="mt-1 text-xs text-[#6E6265] leading-relaxed">
              An interactive map centered on your real connections and interests.
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#1B1718]">Gravity Circles</p>
            <p className="mt-1 text-xs text-[#6E6265] leading-relaxed">
              Public and private communities anchored in genuine shared curiosity.
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#1B1718]">Zero Fabrications</p>
            <p className="mt-1 text-xs text-[#6E6265] leading-relaxed">
              Every post, follower, conversation, and circle belongs to a real person.
            </p>
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-[#FFFDFB]">
        <div className="w-full max-w-md">
          {unverifiedUser ? (
            <div className="bg-white border border-[#EDE1E3] rounded-2xl p-6 sm:p-8 shadow-[0_4px_20px_-6px_rgba(38,22,26,0.06)]">
              <div className="w-12 h-12 rounded-full bg-[#FCEAEA] text-[#C44556] flex items-center justify-center mb-5">
                <MailCheck className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-bold text-[#1B1718]">Verify your email</h1>
              <p className="mt-2 text-sm text-[#6E6265] leading-relaxed">
                We sent a verification link to <span className="font-medium text-[#1B1718]">{unverifiedUser.email}</span>. Verify your address to activate your ORBIT account and finish setting up your profile.
              </p>

              {error && (
                <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}
              {infoMessage && (
                <div className="mt-4 p-3 rounded-xl bg-[#FCEAEA] border border-[#D85465]/25 text-xs text-[#C24253]">
                  {infoMessage}
                </div>
              )}

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleCheckVerified}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  I&apos;ve verified my email
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-[#1B1718] text-sm font-medium transition-colors"
                >
                  Resend verification email
                </button>
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="w-full py-2 text-xs text-[#6E6265] hover:text-[#1B1718] transition-colors"
                >
                  Use a different account
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#EDE1E3] rounded-2xl p-6 sm:p-8 shadow-[0_4px_20px_-6px_rgba(38,22,26,0.06)]">
              {/* Mode switcher */}
              <div className="flex items-center gap-1 p-1 bg-[#FDF5F6] border border-[#EDE1E3] rounded-xl mb-7">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setInfoMessage('');
                  }}
                  className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'signin'
                      ? 'bg-white text-[#1B1718] shadow-2xs'
                      : 'text-[#6E6265] hover:text-[#1B1718]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                    setInfoMessage('');
                  }}
                  className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-[#1B1718] shadow-2xs'
                      : 'text-[#6E6265] hover:text-[#1B1718]'
                  }`}
                >
                  Create account
                </button>
              </div>

              <h1 className="font-display text-2xl font-bold text-[#1B1718]">
                {mode === 'signin'
                  ? 'Welcome back to ORBIT'
                  : mode === 'register'
                    ? 'Join ORBIT'
                    : 'Reset your password'}
              </h1>
              <p className="mt-1.5 text-sm text-[#6E6265]">
                {mode === 'signin'
                  ? 'Sign in to reach your connections and Gravity Circles.'
                  : mode === 'register'
                    ? 'Create your account to start building your personal Orbit.'
                    : 'Enter your email to receive a password recovery link.'}
              </p>

              {error && (
                <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
                  {error}
                </div>
              )}

              {showProviderSetupTip && (
                <div className="mt-3 p-4 rounded-xl bg-[#FCEAEA] border border-[#D85465]/25 text-xs text-[#1B1718] leading-relaxed space-y-2">
                  <p className="font-semibold text-[#C24253]">How to enable Email/Password in Firebase Console</p>
                  <ol className="list-decimal list-inside space-y-1 text-[#6E6265]">
                    <li>
                      Open{' '}
                      <a
                        href="https://console.firebase.google.com/project/primal-vehicle-2g33w/authentication/providers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#C44556] underline"
                      >
                        Firebase Authentication → Sign-in method
                      </a>{' '}
                      for project <span className="font-medium text-[#1B1718]">primal-vehicle-2g33w</span>.
                    </li>
                    <li>Click <span className="font-medium text-[#1B1718]">Add new provider</span> → <span className="font-medium text-[#1B1718]">Email/Password</span>.</li>
                    <li>Toggle <span className="font-medium text-[#1B1718]">Enable</span> on and click <span className="font-medium text-[#1B1718]">Save</span>.</li>
                  </ol>
                  <p className="text-[#6E6265]">
                    Or{' '}
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="font-semibold text-[#C44556] underline"
                    >
                      sign in with Google right now
                    </button>{' '}
                    (already enabled).
                  </p>
                </div>
              )}

              {infoMessage && (
                <div className="mt-4 p-3.5 rounded-xl bg-[#FCEAEA] border border-[#D85465]/25 text-xs text-[#C24253] leading-relaxed">
                  {infoMessage}
                </div>
              )}

              {mode === 'signin' && (
                <form onSubmit={handleSignIn} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="signin-email" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Email address
                    </label>
                    <input
                      id="signin-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="signin-password" className="block text-xs font-medium text-[#1B1718]">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setError('');
                          setInfoMessage('');
                        }}
                        className="text-xs font-medium text-[#C44556] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E6265] hover:text-[#1B1718]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Sign in
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegister} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Full name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      maxLength={60}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-username" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Unique username
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#6E6265]">@</span>
                      <input
                        id="reg-username"
                        type="text"
                        required
                        maxLength={30}
                        value={username}
                        onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                        placeholder="your_handle"
                        className="w-full pl-8 pr-9 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                      />
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        {usernameStatus === 'checking' && (
                          <Loader2 className="w-4 h-4 text-[#6E6265] animate-spin" />
                        )}
                        {usernameStatus === 'available' && (
                          <Check className="w-4 h-4 text-emerald-600" aria-label="Username available" />
                        )}
                        {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                          <X className="w-4 h-4 text-red-600" aria-label="Username unavailable" />
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-[#6E6265]">
                      {usernameStatus === 'taken'
                        ? 'This username is already taken.'
                        : usernameStatus === 'invalid'
                          ? 'Use 3–30 lowercase letters, numbers, or underscores.'
                          : usernameStatus === 'available'
                            ? 'Username is available.'
                            : '3–30 lowercase letters, numbers, or underscores.'}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E6265] hover:text-[#1B1718]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {password.length > 0 && (
                      <div className="mt-2">
                        <div className="flex gap-1 h-1">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`flex-1 rounded-full ${
                                passwordStrength.score >= step
                                  ? passwordStrength.score >= 4
                                    ? 'bg-emerald-600'
                                    : passwordStrength.score >= 3
                                      ? 'bg-[#D85465]'
                                      : 'bg-amber-500'
                                  : 'bg-[#EDE1E3]'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="mt-1 text-[11px] text-[#6E6265]">
                          Strength: <span className="font-medium text-[#1B1718]">{passwordStrength.label}</span> — 8+ chars, uppercase, lowercase, number
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Confirm password
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] placeholder:text-[#6E6265]/60 focus:bg-white focus:border-[#D85465] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Create ORBIT account
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="reset-email" className="block text-xs font-medium text-[#1B1718] mb-1.5">
                      Account email address
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE1E3] bg-[#FFFDFB] text-sm text-[#1B1718] focus:bg-white focus:border-[#D85465] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#D85465] hover:bg-[#C24253] text-white text-sm font-medium transition-colors disabled:opacity-60"
                  >
                    {loading ? 'Sending...' : 'Send recovery link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError('');
                      setInfoMessage('');
                    }}
                    className="w-full py-2 text-xs font-medium text-[#6E6265] hover:text-[#1B1718]"
                  >
                    Back to Sign in
                  </button>
                </form>
              )}

              {mode !== 'reset' && (
                <>
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-[#EDE1E3]" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="px-3 bg-white text-[#6E6265]">or continue with</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleSignIn}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-[#1B1718] text-sm font-medium inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    Continue with Google
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGuestSignIn}
                    className="w-full mt-2.5 py-2.5 px-4 rounded-xl border border-[#EDE1E3] bg-white hover:bg-[#FDF5F6] text-[#1B1718] text-sm font-medium inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
                  >
                    <Compass className="w-4 h-4 text-[#C44556]" />
                    Continue as Guest
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
