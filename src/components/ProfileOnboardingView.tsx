import React, { useState } from 'react';
import { Plus, X, Check } from 'lucide-react';
import {
  SERVICE_CATEGORIES,
  validateProviderProfileInput,
  type ProviderProfile,
  type ServiceCategory,
  type ServiceMode,
  type WhopPlanId,
} from '../utils/marketplace';

interface ProfileOnboardingViewProps {
  existingProfile: ProviderProfile | null;
  defaultFullName: string;
  activePlanId: WhopPlanId;
  isFirstTimePrompt: boolean;
  emailVerified: boolean;
  activeMode: 'buyer' | 'seller';
  onChangeActiveMode: (mode: 'buyer' | 'seller') => Promise<void>;
  onSendVerificationEmail: () => Promise<void>;
  onRefreshEmailVerification: () => Promise<void>;
  onSaveProfile: (profileData: {
    fullName: string;
    headline: string;
    bio: string;
    category: ServiceCategory;
    serviceMode: ServiceMode;
    location: string;
    locationLat?: number;
    locationLng?: number;
    hourlyRate: number;
    skills: string[];
    availability: string;
  }) => Promise<void>;
  onSkipToDirectory: () => void;
}

const SUGGESTED_SKILLS: Record<ServiceCategory, string[]> = {
  'Engineering & Web': ['TypeScript', 'React', 'Node.js', 'Python', 'API Integration'],
  'Design & Brand': ['Figma', 'Brand Identity', 'UI Design', 'Design Systems', 'Packaging'],
  'Home & Trades': ['Electrical', 'Plumbing', 'Carpentry', 'Smart Home', 'Site Inspection'],
  'Coaching & Wellness': ['Executive Coaching', 'Strength Training', 'Nutrition', 'Mobility'],
  'Photography & Media': ['Architectural Photo', 'Video Editing', 'Color Grading', 'Portraits'],
  'Operations & Finance': ['Bookkeeping', 'Financial Modeling', 'Tax Prep', 'SOP Systems'],
};

export function ProfileOnboardingView({
  existingProfile,
  defaultFullName,
  activePlanId,
  isFirstTimePrompt,
  emailVerified,
  activeMode,
  onChangeActiveMode,
  onSendVerificationEmail,
  onRefreshEmailVerification,
  onSaveProfile,
  onSkipToDirectory,
}: ProfileOnboardingViewProps) {
  const [fullName, setFullName] = useState(existingProfile?.fullName ?? defaultFullName);
  const [headline, setHeadline] = useState(existingProfile?.headline ?? '');
  const [category, setCategory] = useState<ServiceCategory>(
    existingProfile?.category ?? 'Engineering & Web'
  );
  const [serviceMode, setServiceMode] = useState<ServiceMode>(
    existingProfile?.serviceMode ?? 'both'
  );
  const [location, setLocation] = useState(
    existingProfile?.location ?? 'Remote & Local'
  );
  const [locationLat, setLocationLat] = useState<number | undefined>(existingProfile?.locationLat);
  const [locationLng, setLocationLng] = useState<number | undefined>(existingProfile?.locationLng);
  const [locationStatus, setLocationStatus] = useState('');
  const [hourlyRate, setHourlyRate] = useState(
    String(existingProfile?.hourlyRate ?? 95)
  );
  const [availability, setAvailability] = useState(
    existingProfile?.availability ?? 'Mon–Fri, 9am–5pm'
  );
  const [bio, setBio] = useState(existingProfile?.bio ?? '');
  const [skills, setSkills] = useState<string[]>(existingProfile?.skills ?? []);
  const [skillInput, setSkillInput] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [verificationSending, setVerificationSending] = useState(false);
  const [verificationChecking, setVerificationChecking] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [locallyVerified, setLocallyVerified] = useState(emailVerified);
  const [modeSaving, setModeSaving] = useState(false);
  const [modeError, setModeError] = useState('');

  React.useEffect(() => {
    setLocallyVerified(emailVerified);
  }, [emailVerified]);

  const handleSendVerification = async () => {
    setVerificationSending(true);
    setVerificationMessage('');
    try {
      await onSendVerificationEmail();
      setVerificationMessage('Verification email sent. Check your inbox and spam folder, then tap the link in the email.');
    } catch (error) {
      setVerificationMessage(error instanceof Error ? error.message : 'Unable to send the verification email. Please try again.');
    } finally {
      setVerificationSending(false);
    }
  };

  const handleCheckVerification = async () => {
    setVerificationChecking(true);
    setVerificationMessage('');
    try {
      await onRefreshEmailVerification();
      setLocallyVerified(true);
      setVerificationMessage('Email verified! You can now publish your professional profile.');
    } catch (error) {
      setVerificationMessage(error instanceof Error ? error.message : 'Email verification has not been detected yet.');
    } finally {
      setVerificationChecking(false);
    }
  };

  const addSkill = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (skills.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSkillInput('');
      return;
    }
    if (skills.length >= 12) {
      setErrors((prev) => ({ ...prev, skills: 'Maximum of 12 skills allowed.' }));
      return;
    }
    setSkills((prev) => [...prev, cleaned]);
    setSkillInput('');
    setErrors((prev) => {
      const next = { ...prev };
      delete next.skills;
      return next;
    });
  };

  const removeSkill = (skillToRemove: string) => {
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedBanner(false);
    const parsedRate = Number(hourlyRate);
    const payload = {
      fullName: fullName.trim(),
      headline: headline.trim(),
      bio: bio.trim(),
      category,
      serviceMode,
      location: location.trim(),
      locationLat,
      locationLng,
      hourlyRate: parsedRate,
      skills,
      availability: availability.trim(),
    };

    const validationErrors = validateProviderProfileInput(payload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSaveProfile(payload);
      setSavedBanner(true);
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-[900px] mx-auto px-6 py-10">
      <div className="mb-6 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Profile settings · Active mode</p>
            <h2 className="mt-1 text-lg font-bold text-zinc-950">{activeMode === 'buyer' ? 'Buying mode' : 'Selling mode'}</h2>
            <p className="mt-1 max-w-xl text-sm text-zinc-600">This only changes your active workspace. Your email, bookings, service posts and account stay together.</p>
          </div>
          <button type="button" disabled={modeSaving} onClick={async () => {
            setModeSaving(true); setModeError('');
            try { await onChangeActiveMode(activeMode === 'buyer' ? 'seller' : 'buyer'); }
            catch (error) { setModeError(error instanceof Error ? error.message : 'Could not change active mode.'); }
            finally { setModeSaving(false); }
          }} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {modeSaving ? 'Switching…' : activeMode === 'buyer' ? 'Switch to Selling' : 'Switch to Buying'}
          </button>
        </div>
        {modeError && <p role="alert" className="mt-3 text-xs text-red-700">{modeError}</p>}
      </div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1.5">
            {isFirstTimePrompt
              ? 'Welcome — Complete Your Professional Profile'
              : existingProfile
                ? 'Edit Your Service Post'
                : 'Create Your Service Post'}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 text-balance">
            {existingProfile ? 'Edit professional profile' : 'Create a service post'}
          </h1>
          <p className="text-sm text-zinc-600 mt-2 max-w-2xl">
            Post the work you offer. It will appear in the service feed so buyers can open it, book you, and leave a rating after the job is completed.
          </p>
        </div>

        {isFirstTimePrompt && (
          <button
            type="button"
            onClick={onSkipToDirectory}
            className="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Browse directory first
          </button>
        )}
      </div>

      {savedBanner && (
        <div
          role="status"
          className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-900">
            <Check className="w-4 h-4 text-emerald-700" />
            <span>Your service post is live in the feed.</span>
          </div>
          <button
            type="button"
            onClick={onSkipToDirectory}
            className="text-xs font-semibold text-emerald-900 underline underline-offset-4 cursor-pointer"
          >
            View your post
          </button>
        </div>
      )}

      {errors.form && (
        <div
          role="alert"
          className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
        >
          {errors.form}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-8"
      >
        {/* Section 1: Core Identity */}
        <div className="space-y-5">
          <h2 className="text-base font-semibold text-zinc-950 border-b border-zinc-100 pb-3">
            01. Your Name &amp; Service
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="profile-fullname" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Jordan Taylor"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              />
              {errors.fullName && (
                <p className="text-xs text-red-700 mt-1">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="profile-category" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Primary Category
              </label>
              <select
                id="profile-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              >
                {SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="text-xs text-red-700 mt-1">{errors.category}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="profile-headline" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Professional Headline
            </label>
            <input
              id="profile-headline"
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g., Senior Full-Stack Engineer or Licensed Residential Electrician"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
            />
            {errors.headline && (
              <p className="text-xs text-red-700 mt-1">{errors.headline}</p>
            )}
          </div>
        </div>

        {/* Section 2: Delivery Mode & Rates */}
        <div className="space-y-5">
          <h2 className="text-base font-semibold text-zinc-950 border-b border-zinc-100 pb-3">
            02. Booking &amp; Pricing
          </h2>

          <div>
            <span className="block text-xs font-medium text-zinc-700 mb-2">
              How do you perform services?
            </span>
            <div className="inline-flex p-1 bg-zinc-100 rounded-lg gap-1">
              {(
                [
                  { value: 'online', label: 'Online Only' },
                  { value: 'physical', label: 'In-Person Only' },
                  { value: 'both', label: 'Online & In-Person' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setServiceMode(option.value)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    serviceMode === option.value
                      ? 'bg-white text-zinc-950 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {errors.serviceMode && (
              <p className="text-xs text-red-700 mt-1">{errors.serviceMode}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label htmlFor="profile-location" className="block text-xs font-medium text-zinc-700 mb-1.5">
                City or Coverage Area
              </label>
              <input
                id="profile-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Seattle, WA or Remote"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              />
              {errors.location && (
                <p className="text-xs text-red-700 mt-1">{errors.location}</p>
              )}
              {serviceMode !== 'online' && (
                <div className="mt-2">
                  <button type="button" onClick={() => {
                    if (!navigator.geolocation) { setLocationStatus('Location detection is not supported by this device.'); return; }
                    setLocationStatus('Requesting location permission…');
                    navigator.geolocation.getCurrentPosition(
                      (position) => {
                        setLocationLat(position.coords.latitude);
                        setLocationLng(position.coords.longitude);
                        setLocationStatus('Service area location saved. Your exact coordinates are not shown publicly.');
                      },
                      () => setLocationStatus('Location unavailable. Check browser permission or enter your city/area above.'),
                      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
                    );
                  }} className="text-xs font-semibold text-blue-700 underline underline-offset-2">
                    {locationLat !== undefined ? 'Update service area location' : 'Use device location for local search'}
                  </button>
                  {locationStatus && <p className="mt-1 text-[11px] text-zinc-500">{locationStatus}</p>}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="profile-rate" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Hourly Rate (USD)
              </label>
              <input
                id="profile-rate"
                type="number"
                min={15}
                max={2500}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              />
              {errors.hourlyRate && (
                <p className="text-xs text-red-700 mt-1">{errors.hourlyRate}</p>
              )}
            </div>

            <div>
              <label htmlFor="profile-availability" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Weekly Availability
              </label>
              <input
                id="profile-availability"
                type="text"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="e.g., Mon–Fri, 9am–5pm"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              />
              {errors.availability && (
                <p className="text-xs text-red-700 mt-1">{errors.availability}</p>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: Skills & Overview */}
        <div className="space-y-5">
          <h2 className="text-base font-semibold text-zinc-950 border-b border-zinc-100 pb-3">
            03. Post Description &amp; Skills
          </h2>

          <div>
            <label htmlFor="profile-skill-input" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Add Searchable Skills ({skills.length}/12)
            </label>
            <div className="flex gap-2">
              <input
                id="profile-skill-input"
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill(skillInput);
                  }
                }}
                placeholder="Type a skill and press Add (e.g., Solar Setup, Next.js)"
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addSkill(skillInput)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-zinc-900 bg-zinc-100 border border-zinc-200 rounded-lg hover:bg-zinc-200 transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Skill</span>
              </button>
            </div>

            {skills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-zinc-800 bg-zinc-100 border border-zinc-200 rounded-md"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      aria-label={`Remove skill ${skill}`}
                      className="text-zinc-500 hover:text-zinc-950 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span>Quick add:</span>
              {SUGGESTED_SKILLS[category].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => addSkill(suggestion)}
                  className="text-zinc-700 hover:text-blue-700 underline underline-offset-2 cursor-pointer"
                >
                  + {suggestion}
                </button>
              ))}
            </div>
            {errors.skills && (
              <p className="text-xs text-red-700 mt-1">{errors.skills}</p>
            )}
          </div>

          <div>
            <label htmlFor="profile-bio" className="block text-xs font-medium text-zinc-700 mb-1.5">
              Describe the work you offer
            </label>
            <textarea
              id="profile-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Summarize your background, tools, licensing or portfolio highlights, and what clients receive in a typical booking."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 focus:border-blue-700 focus:outline-none"
            />
            {errors.bio && (
              <p className="text-xs text-red-700 mt-1">{errors.bio}</p>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-zinc-500">
            Active Whop Tier: <span className="font-medium text-zinc-900 capitalize">{activePlanId}</span>
          </p>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving ? 'Publishing Profile...' : existingProfile ? 'Update Service Post' : 'Publish Service Post'}
          </button>
        </div>
      </form>
    </section>
  );
}
