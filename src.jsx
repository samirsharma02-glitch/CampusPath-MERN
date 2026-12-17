import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimateUIProvider } from '@animate-ui/react/provider';
import * as Dialog from '@animate-ui/react/primitives/radix-ui/dialog';
import { generateAptitudeQuestions, generateCodingPrompt, generateInterviewQuestions, generateMockTestQuestions } from './assessmentGenerator.js';
import { sampleDrives } from './sampleDrives.js';
import { FeedPage, NetworkPage, ProfilePage } from './social.jsx';
import './style.css';
import './theme.css';

let token = sessionStorage.getItem('token');

async function api(url, method = 'GET', body) {
  let response;
  try {
    response = await fetch('/api' + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw Error('Could not connect to CampusPath. Check your internet connection and try again.');
    }
    throw error;
  }
  const responseText = await response.text();
  let data;
  if (!responseText.trim()) {
    throw Error(
      response.ok
        ? 'The server returned an empty response.'
        : `The server returned an empty error response (HTTP ${response.status}).`,
    );
  }
  try {
    data = JSON.parse(responseText);
  } catch {
    throw Error(
      response.ok
        ? 'The server returned an invalid response instead of JSON.'
        : `The server returned a non-JSON error response (HTTP ${response.status}). Check that the API server is running.`,
    );
  }
  if (!response.ok) {
    throw Error(
      typeof data.error === 'string' ? data.error : `Request failed (HTTP ${response.status})`,
    );
  }
  return data;
}

async function apiUpload(url, formData) {
  const response = await fetch('/api' + url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token },
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || `Upload failed (HTTP ${response.status})`);
  return data;
}

const formValues = (event) => Object.fromEntries(new FormData(event.currentTarget));
const dateLabel = (value) => (value ? new Date(value).toLocaleDateString() : 'Not scheduled');

const navigation = {
  STUDENT: [
    { name: 'Home feed', tab: 'Feed', icon: '⌂' },
    { name: 'My network', tab: 'Network', icon: '♙' },
    { name: 'My profile', tab: 'Profile', icon: '◉' },
    { name: 'Dashboard', icon: '▦' },
    { name: 'Explore drives', tab: 'Drives', icon: '⌕' },
    { name: 'My applications', tab: 'Applications', icon: '▤' },
    { name: 'Practice & prep', tab: 'Practice', icon: '✦' },
  ],
  COMPANY: [
    { name: 'Home feed', tab: 'Feed', icon: '⌂' },
    { name: 'My network', tab: 'Network', icon: '♙' },
    { name: 'Company profile', tab: 'Profile', icon: '◉' },
    { name: 'Dashboard', icon: '⌂' },
    { name: 'My drives', tab: 'Drives', icon: '◫' },
    { name: 'Applicants', tab: 'Applications', icon: '♙' },
    { name: 'Create a drive', tab: 'Create drive', icon: '+' },
  ],
  ADMIN: [
    { name: 'Home feed', tab: 'Feed', icon: '⌂' },
    { name: 'My network', tab: 'Network', icon: '♙' },
    { name: 'My profile', tab: 'Profile', icon: '◉' },
    { name: 'Dashboard', icon: '⌂' },
    { name: 'All drives', tab: 'Drives', icon: '◫' },
    { name: 'Applications', tab: 'Applications', icon: '▤' },
    { name: 'Company approvals', tab: 'Companies', icon: '✓' },
    { name: 'Placement reports', tab: 'Statistics', icon: '▥' },
    { name: 'Create a drive', tab: 'Create drive', icon: '+' },
  ],
};

function App() {
  const [user, setUser] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset-token') || '');
  const [resetLink, setResetLink] = useState('');
  const [role, setRole] = useState('STUDENT');
  const [tab, setTab] = useState('Feed');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [aptitudeEnabled, setAptitudeEnabled] = useState(false);
  const [draftQuestions, setDraftQuestions] = useState([]);
  const [codingEnabled, setCodingEnabled] = useState(false);
  const [draftCodingPrompt, setDraftCodingPrompt] = useState('');
  const [mockInterviewEnabled, setMockInterviewEnabled] = useState(false);
  const [draftInterviewQuestions, setDraftInterviewQuestions] = useState([]);
  const [draftTitle, setDraftTitle] = useState('');
  const [test, setTest] = useState(null);
  const [selectedDrive, setSelectedDrive] = useState(null);
  const [codingApplication, setCodingApplication] = useState(null);
  const [codingReview, setCodingReview] = useState(null);
  const [search, setSearch] = useState('');
  const [applicationStatus, setApplicationStatus] = useState('All');
  const [driveFilter, setDriveFilter] = useState('All');
  const [driveSort, setDriveSort] = useState('Newest');
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    const syncResetToken = () => {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const token = hashParams.get('reset-token')
        || new URLSearchParams(window.location.search).get('reset-token')
        || '';
      setResetToken(token);
      if (token) {
        setForgotPassword(false);
        setRegistering(false);
        setMessage('');
      }
    };
    syncResetToken();
    window.addEventListener('hashchange', syncResetToken);
    window.addEventListener('popstate', syncResetToken);
    return () => {
      window.removeEventListener('hashchange', syncResetToken);
      window.removeEventListener('popstate', syncResetToken);
    };
  }, []);

  const act = async (action) => {
    setMessage('');
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const loadData = async (currentTab = tab, currentUser = user) => {
    if (!currentUser) return {};
    if (currentTab === 'Feed') {
      const [posts, network] = await Promise.all([api('/feed'), api('/network')]);
      return { posts, network };
    }
    if (currentTab === 'Network') return { network: await api('/network') };
    if (currentTab === 'Dashboard' || currentTab === 'Drives') {
      const [drives, applications] = await Promise.all([
        api('/drives'),
        api('/applications'),
      ]);
      if (currentTab === 'Dashboard' && currentUser.role === 'ADMIN') {
        const [stats, companies] = await Promise.all([api('/stats'), api('/companies')]);
        return { drives, applications, stats, companies };
      }
      return { drives, applications };
    }
    if (currentTab === 'Applications') return { applications: await api('/applications') };
    if (currentTab === 'Companies') return { companies: await api('/companies') };
    if (currentTab === 'Statistics') return { stats: await api('/stats') };
    if (currentTab === 'Profile' && currentUser.role === 'STUDENT') return { jobMatches: await api('/job-matches') };
    return {};
  };

  const reload = async () => {
    const nextData = await loadData();
    setData(nextData);
  };

  const refreshCompanyApproval = () => act(async () => {
    const updatedUser = await api('/me');
    setUser(updatedUser);
    setMessage(updatedUser.approved
      ? 'Company approved. You can now publish placement drives.'
      : 'Approval is still pending. Please contact your campus placement administrator.');
  });

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    api('/me')
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        sessionStorage.removeItem('token');
        token = null;
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setData({});
    setLoading(true);
    loadData(tab, user)
      .then((nextData) => {
        if (active) setData(nextData);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, tab]);

  const logout = () => {
    sessionStorage.removeItem('token');
    token = null;
    setUser(null);
    setTab('Feed');
    setData({});
    setTest(null);
    setSelectedDrive(null);
    setCodingApplication(null);
    setCodingReview(null);
    setMessage('');
    setGlobalSearch('');
    setSearch('');
  };

  const selectTab = (nextTab) => {
    setTab(nextTab);
    setTest(null);
    setSelectedDrive(null);
    setCodingApplication(null);
    setCodingReview(null);
    if (nextTab !== 'Create drive') {
      setAptitudeEnabled(false);
      setDraftQuestions([]);
      setCodingEnabled(false);
      setDraftCodingPrompt('');
      setMockInterviewEnabled(false);
      setDraftInterviewQuestions([]);
      setDraftTitle('');
    }
    setSearch('');
    setApplicationStatus('All');
    setDriveFilter('All');
    setDriveSort('Newest');
    setMessage('');
  };

  if (!user) {
    return (
      <>
        <main className="auth-page">
          <section className="auth-story">
          <a className="brand brand-light" href="/" aria-label="CampusPath home">
            <span className="brand-mark transition-transform duration-300 hover:rotate-6 hover:scale-105">C</span> CampusPath
          </a>
          <div className="story-copy">
            <span className="eyebrow eyebrow-light">THE CAMPUS-TO-CAREER PLATFORM</span>
            <h1>Your next chapter starts <span>here.</span></h1>
            <p>
              Discover opportunities, connect with employers and take a confident step from
              campus into your career.
            </p>
            <div className="story-proof">
              <span className="proof-icon">✓</span>
              Built for students, employers and placement teams
            </div>
            <div className="story-path" aria-label="How CampusPath helps">
              <span className="story-path-label">YOUR JOURNEY STARTS HERE</span>
              <ol className="story-path-steps">
                <li>
                  <span className="story-path-number">01</span>
                  <strong>Discover</strong>
                  <small>Explore opportunities</small>
                </li>
                <li>
                  <span className="story-path-number">02</span>
                  <strong>Connect</strong>
                  <small>Meet employers</small>
                </li>
                <li>
                  <span className="story-path-number">03</span>
                  <strong>Apply</strong>
                  <small>Take your next step</small>
                </li>
              </ol>
            </div>
          </div>
          <span className="auth-footnote">A smarter path to your future.</span>
          </section>

          <section className="auth-side">
          <form
            className="auth-card"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const values = formValues(event);
              act(async () => {
                if (resetToken) {
                  if (values.password !== values.confirmPassword) throw Error('Passwords do not match.');
                  await api('/reset-password', 'POST', { token: resetToken, password: values.password });
                  form.reset();
                  setResetToken('');
                  setForgotPassword(false);
                  setResetLink('');
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  setMessage('Password updated. Sign in with your new password.');
                } else if (forgotPassword) {
                  const result = await api('/forgot-password', 'POST', { email: values.email });
                  setMessage(result.message);
                  setResetLink(result.resetUrl || '');
                } else if (registering) {
                  await api('/register', 'POST', { ...values, role });
                  setRegistering(false);
                  setMessage(role === 'COMPANY'
                    ? 'Company account created. Sign in, then ask an administrator to approve your account before publishing drives.'
                    : 'Your account is ready. Sign in to continue.');
                } else {
                  const result = await api('/login', 'POST', values);
                  token = result.token;
                  sessionStorage.setItem('token', token);
                  setUser(result.user);
                }
              });
            }}
          >
            <span className="eyebrow">WELCOME TO CAMPUSPATH</span>
            <h2>{resetToken ? 'Choose a new password' : forgotPassword ? 'Reset your password' : registering ? 'Create your account' : 'Good to see you again'}</h2>
            <p className="auth-subtitle">
              {resetToken
                ? 'Choose a strong password with at least 8 characters.'
                : forgotPassword
                  ? 'Enter your account email and we’ll send a reset link if it matches an account.'
                  : registering
                    ? 'A few details and you’re ready to get started.'
                    : 'Sign in to pick up where you left off.'}
            </p>

            {registering && !forgotPassword && !resetToken && (
              <>
                <label className="field-label">
                  {role === 'COMPANY' ? 'Company or contact name' : 'Full name'}
                  <input name="name" autoComplete="name" placeholder="e.g. Alex Morgan" required />
                </label>
                <label className="field-label">
                  I’m joining as
                  <select value={role} onChange={(event) => setRole(event.target.value)}>
                    <option value="STUDENT">Student</option>
                    <option value="COMPANY">Employer / Company</option>
                  </select>
                </label>
                {role === 'STUDENT' && (
                  <div className="form-row">
                    <label className="field-label">
                      Department
                      <input name="department" placeholder="e.g. Computer Science" required />
                    </label>
                    <label className="field-label">
                      Graduation year
                      <input
                        name="year"
                        type="number"
                        min="2020"
                        max="2100"
                        placeholder="2027"
                        required
                      />
                    </label>
                  </div>
                )}
                {role === 'STUDENT' && (
                  <label className="field-label">
                    Current CGPA <span className="field-hint">(out of 10)</span>
                    <input
                      name="cgpa"
                      type="number"
                      min="0"
                      max="10"
                      step="0.01"
                      placeholder="e.g. 8.25"
                      required
                    />
                  </label>
                )}
              </>
            )}

            {!resetToken && <label className="field-label">
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                required
              />
            </label>}
            {!forgotPassword && <label className="field-label">
              {resetToken ? 'New password' : 'Password'}
              <input
                name="password"
                type="password"
                autoComplete={registering || resetToken ? 'new-password' : 'current-password'}
                placeholder={registering || resetToken ? 'At least 8 characters' : 'Enter your password'}
                minLength={registering || resetToken ? 8 : undefined}
                required
              />
            </label>}
            {resetToken && <label className="field-label">
              Confirm new password
              <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
            </label>}
            <button className="button button-primary button-wide" disabled={busy}>
              {busy ? 'Please wait…' : resetToken ? 'Update password' : forgotPassword ? 'Send reset link' : registering ? 'Create account' : 'Sign in'}
            </button>
            <p className="form-message" role="status">{message}</p>
            {resetLink && <a className="button button-primary button-wide" href={resetLink}>Open password reset page</a>}
            <div className="auth-switch">
              {resetToken ? (
                <button type="button" className="text-button" onClick={() => {
                  setResetToken('');
                  setResetLink('');
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  setMessage('');
                }}>Back to sign in</button>
              ) : forgotPassword ? (
                <button type="button" className="text-button" onClick={() => { setForgotPassword(false); setResetLink(''); setMessage(''); }}>Back to sign in</button>
              ) : (
                <>
                  {registering ? 'Already have an account?' : 'New to CampusPath?'}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setRegistering(!registering);
                      setMessage('');
                    }}
                  >
                    {registering ? 'Sign in' : 'Create an account'}
                  </button>
                </>
              )}
            </div>
            {!registering && !forgotPassword && !resetToken && <button type="button" className="text-button" onClick={() => { setForgotPassword(true); setMessage(''); }}>Forgot password?</button>}
          </form>
          <p className="auth-legal">Secure access for your campus community</p>
          </section>
        </main>
        <CampusPathGuide
          user={null}
          onOpenAuth={(action) => {
            if (resetToken) {
              setResetToken('');
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }
            setRegistering(action === 'register');
            setForgotPassword(action === 'forgot');
            setResetLink('');
            setMessage('');
          }}
        />
      </>
    );
  }

  const drives = data.drives || [];
  const applications = data.applications || [];
  const companies = data.companies || [];
  const stats = data.stats || { students: 0, selected: 0, drives: 0, departments: {} };
  const appliedDriveIds = new Set(
    applications.map((application) => application.drive?._id).filter(Boolean),
  );
  const isEligible = (drive) => {
    if (user.role !== 'STUDENT') return false;
    const departmentMatches =
      !drive.department || drive.department.toLowerCase() === user.department?.toLowerCase();
    return (
      new Date(drive.deadline).getTime() > Date.now() &&
      Number(user.cgpa) >= Number(drive.minCgpa) &&
      departmentMatches
    );
  };
  const closingSoon = (drive) => {
    const timeLeft = new Date(drive.deadline).getTime() - Date.now();
    return timeLeft > 0 && timeLeft <= 7 * 24 * 60 * 60 * 1000;
  };
  const filteredDrives = drives.filter((drive) => {
    const text = `${drive.title} ${drive.company} ${drive.description} ${drive.department || ''}`;
    const matchesSearch = text.toLowerCase().includes(search.toLowerCase());
    const deadlineOpen = new Date(drive.deadline).getTime() > Date.now();
    const matchesFilter = driveFilter === 'All'
      || (driveFilter === 'Eligible' && isEligible(drive))
      || (driveFilter === 'Applied' && appliedDriveIds.has(drive._id))
      || (driveFilter === 'Closing soon' && closingSoon(drive))
      || (driveFilter === 'Open' && deadlineOpen)
      || (driveFilter === 'Closed' && !deadlineOpen);
    return matchesSearch && matchesFilter;
  }).sort((a, b) => {
    if (driveSort === 'Deadline') {
      const aDeadline = new Date(a.deadline).getTime();
      const bDeadline = new Date(b.deadline).getTime();
      const aOpen = aDeadline > Date.now();
      const bOpen = bDeadline > Date.now();
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      return aDeadline - bDeadline;
    }
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
  const filteredSampleDrives = sampleDrives.filter((drive) => {
    const text = `${drive.title} ${drive.company} ${drive.description} ${drive.department}`;
    return text.toLowerCase().includes(search.trim().toLowerCase());
  });
  const showSampleDrives = ['STUDENT', 'ADMIN'].includes(user.role) && driveFilter === 'All';
  const driveFilterOptions = user.role === 'STUDENT'
    ? [
      ['All', drives.length],
      ['Eligible', drives.filter(isEligible).length],
      ['Applied', drives.filter((drive) => appliedDriveIds.has(drive._id)).length],
      ['Closing soon', drives.filter(closingSoon).length],
    ]
    : [
      ['All', drives.length],
      ['Open', drives.filter((drive) => new Date(drive.deadline).getTime() > Date.now()).length],
      ['Closed', drives.filter((drive) => new Date(drive.deadline).getTime() <= Date.now()).length],
    ];
  const filteredApplications = applications.filter((application) => {
    const text = `${application.drive?.title || ''} ${application.drive?.company || ''} ${
      application.student?.name || ''
    } ${application.status}`;
    const matchesSearch = text.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (applicationStatus === 'All' || application.status === applicationStatus);
  });
  const pendingCompanies = companies.filter((company) => !company.approved);
  const adminMonthly = (stats.monthlyStudents || []).map((month) => ({
    ...month,
    label: new Date(`${month.month}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short' }),
    drives: 0,
    applications: 0,
  }));
  const adminMonthIndexes = new Map(adminMonthly.map((month, index) => [month.month, index]));
  const addMonthlyCounts = (records, field) => {
    records.forEach((record) => {
      const timestamp = new Date(record.createdAt || '');
      if (Number.isNaN(timestamp.getTime())) return;
      const index = adminMonthIndexes.get(timestamp.toISOString().slice(0, 7));
      if (index !== undefined) adminMonthly[index][field] += 1;
    });
  };
  if (user.role === 'ADMIN') {
    addMonthlyCounts(drives, 'drives');
    addMonthlyCounts(applications, 'applications');
  }
  const navItems = navigation[user.role] || navigation.STUDENT;
  const activeItem = navItems.find((item) => (item.tab || item.name) === tab);

  const pageTitle = activeItem?.name || tab;

  return (
    <>
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="CampusPath home">
          <span className="brand-mark transition-transform duration-300 hover:rotate-6 hover:scale-105">C</span> CampusPath
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map((item) => {
            const itemTab = item.tab || item.name;
            return (
              <button
                key={itemTab}
                className={`nav-link transition-all duration-200 hover:translate-x-1${tab === itemTab ? ' nav-link-active' : ''}`}
                onClick={() => selectTab(itemTab)}
              >
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.name}</span>
                {item.tab === 'Companies' && pendingCompanies.length > 0 && (
                  <span className="nav-count">{pendingCompanies.length}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <span className="help-spark">✦</span>
            <strong>Make your next move</strong>
            <p>Keep your profile up to date and stay ready for new opportunities.</p>
            {user.role === 'STUDENT' && (
              <button className="help-link" onClick={() => selectTab('Drives')}>
                Explore opportunities <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
          <div className="profile-mini">
            <span className="avatar">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            <span className="profile-copy">
              <strong>{user.name}</strong>
              <small>{user.role === 'COMPANY' ? 'Employer account' : user.role.toLowerCase()}</small>
            </span>
            <button className="logout-button" onClick={logout} aria-label="Sign out" title="Sign out">
              ↗
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span><span className="breadcrumb-separator">/</span>
            <strong>{pageTitle}</strong>
          </div>
          <form className="topbar-search search-box" onSubmit={(event) => {
            event.preventDefault();
            setTab('Network');
            setSearch(globalSearch.trim());
            setSelectedDrive(null);
            setMessage('');
          }}>
            <span aria-hidden="true">⌕</span>
            <input value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search people and employers" aria-label="Search people and employers" />
          </form>
          <div className="topbar-right">
            <span className="date-stamp">{new Date().toLocaleDateString(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}</span>
            <span className="topbar-avatar">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            <button className="topbar-logout" onClick={logout}>Sign out</button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">{user.role === 'ADMIN' ? 'CAMPUS OVERVIEW' : 'YOUR CAREER SPACE'}</span>
              <h1>{tab === 'Dashboard' ? `Welcome back, ${user.name?.split(' ')[0] || 'there'}` : pageTitle}</h1>
              <p>
                {tab === 'Dashboard'
                  ? user.role === 'ADMIN'
                    ? 'Here’s what’s happening across your placement portal.'
                    : user.role === 'COMPANY'
                      ? 'Manage your hiring activity and connect with promising candidates.'
                      : 'Your opportunities, applications and next steps — all in one place.'
                  : tab === 'Drives'
                    ? user.role === 'STUDENT'
                      ? 'Find a role that matches your goals and qualifications.'
                      : 'Keep track of the opportunities you’ve shared with students.'
                    : tab === 'Practice'
                      ? 'Build placement readiness with aptitude practice, a timed mock test, and interview prep.'
                    : tab === 'Applications'
                      ? 'Review progress and take action on applications.'
                      : tab === 'Companies'
                        ? 'Review and approve employer accounts joining the portal.'
                        : tab === 'Statistics'
                          ? 'A clear view of student placements across departments.'
                                : tab === 'Feed'
                                  ? 'Share updates and connect with your campus community.'
                                  : tab === 'Network'
                                    ? 'Find members, respond to invitations, and grow your campus network.'
                                    : tab === 'Profile'
                                      ? 'Show people what you are learning, building, and working toward.'
                          : 'Share an opportunity with your campus community.'}
              </p>
            </div>
            {tab === 'Dashboard' && user.role === 'COMPANY' && user.approved && (
              <button className="button button-primary" onClick={() => selectTab('Create drive')}>
                <span className="button-plus">+</span> Create a drive
              </button>
            )}
          </div>

          {user.role === 'COMPANY' && !user.approved && (
            <div className="callout callout-warning">
              <span className="callout-icon">◷</span>
              <div className="approval-callout-copy"><strong>Company approval required</strong><p>Your account is waiting for campus administrator approval. Ask your placement administrator to review it; job publishing unlocks as soon as it’s approved.</p></div>
              <button className="button button-small button-outline" disabled={busy} onClick={refreshCompanyApproval}>Check approval</button>
            </div>
          )}
          {message && <div className="inline-message" role="status">{message}</div>}

          {loading ? (
            <LoadingState label={tab === 'Dashboard' ? 'Loading your workspace' : `Loading ${pageTitle.toLowerCase()}`} />
          ) : (
            <>
          {tab === 'Feed' && (
            <FeedPage
              user={user}
              posts={data.posts || []}
              network={data.network || { people: [], connections: [] }}
              busy={busy}
              onCreatePost={(content) => act(async () => {
                await api('/posts', 'POST', { content });
                await reload();
                setMessage('Your post was shared with the campus community.');
              })}
              onToggleLike={(post) => act(async () => {
                await api(`/posts/${post._id}/reaction`, 'PUT', { liked: !post.likedByMe });
                await reload();
              })}
              onAddComment={(postId, text) => act(async () => {
                await api(`/posts/${postId}/comments`, 'POST', { text });
                await reload();
              })}
              onConnect={(personId) => act(async () => {
                await api(`/network/${personId}/request`, 'POST', {});
                await reload();
                setMessage('Connection invitation sent.');
              })}
              onConnectionAction={(connectionId, action) => act(async () => {
                await api(`/network/${connectionId}`, 'PATCH', { action });
                await reload();
                setMessage(action === 'accept' ? 'Connection accepted.' : 'Network updated.');
              })}
              onOpenProfile={() => selectTab('Profile')}
              onOpenNetwork={() => selectTab('Network')}
              onOpenDrives={() => selectTab('Drives')}
            />
          )}
          {tab === 'Network' && (
            <NetworkPage
              user={user}
              network={data.network || { people: [], connections: [] }}
              search={search}
              onConnect={(personId) => act(async () => {
                await api(`/network/${personId}/request`, 'POST', {});
                await reload();
                setMessage('Connection invitation sent.');
              })}
              onConnectionAction={(connectionId, action) => act(async () => {
                await api(`/network/${connectionId}`, 'PATCH', { action });
                await reload();
                setMessage(action === 'accept' ? 'Connection accepted.' : 'Network updated.');
              })}
            />
          )}
          {tab === 'Profile' && (
            <ProfilePage
              user={user}
              busy={busy}
              jobMatches={data.jobMatches || { matches: [] }}
              onUploadResume={(formData) => act(async () => {
                const resume = await apiUpload('/resume', formData);
                const updatedUser = await api('/me');
                setUser(updatedUser);
                await reload();
                setMessage(`Resume analyzed. ATS score: ${resume.atsScore}/100.`);
              })}
              onSave={(profile) => act(async () => {
                const updatedUser = await api('/me', 'PATCH', profile);
                setUser(updatedUser);
                setMessage('Your profile was saved.');
              })}
            />
          )}
          {tab === 'Practice' && user.role === 'STUDENT' && (
            <StudentPractice user={user} />
          )}
          {tab === 'Dashboard' && user.role === 'STUDENT' && (
            <>
              <div className="welcome-banner">
                <div>
                  <span className="banner-kicker">YOUR CAREER JOURNEY</span>
                  <h2>Small steps lead to big opportunities.</h2>
                  <p>Discover roles that fit your profile and keep an eye on your application progress.</p>
                  <div className="welcome-actions">
                    <button className="button button-white" onClick={() => selectTab('Drives')}>Explore open drives <span aria-hidden="true">→</span></button>
                    <button className="button button-banner-outline" onClick={() => selectTab('Practice')}>Practice now <span aria-hidden="true">→</span></button>
                  </div>
                </div>
                <div className="banner-art" aria-hidden="true"><span>↗</span><i /><b /></div>
              </div>
              <div className="metric-grid">
                <MetricCard label="Open opportunities" value={drives.filter((drive) => new Date(drive.deadline) > new Date()).length} note="Across your campus" icon="◫" tone="blue" />
                <MetricCard label="Applications sent" value={applications.length} note="Your active journey" icon="▤" tone="violet" />
                <MetricCard label="In progress" value={applications.filter((application) => ['Applied', 'Interview'].includes(application.status)).length} note="Awaiting next steps" icon="◷" tone="amber" />
                <MetricCard label="Offers received" value={applications.filter((application) => application.status === 'Selected').length} note="Congratulations!" icon="✦" tone="green" />
              </div>
              <div className="dashboard-insights-grid">
                <ApplicationPipeline applications={applications} role={user.role} onSelectStatus={(status) => { setTab('Applications'); setSearch(''); setApplicationStatus(status); }} />
                <UpcomingDeadlines drives={drives} onViewAll={() => selectTab('Drives')} />
              </div>
              <section className="section-block">
                <div className="section-heading"><div><h2>Employer showcase</h2><p>Fictional sample companies and roles for preview only; these are not live vacancies.</p></div><button className="text-button" onClick={() => selectTab('Drives')}>Explore all <span aria-hidden="true">→</span></button></div>
                <div className="drive-grid">
                  {sampleDrives.slice(0, 3).map((drive) => <DriveCard key={drive._id} drive={drive} user={user} applied={false} eligible={false} onViewDetails={() => setSelectedDrive(drive)} busy={busy} />)}
                </div>
              </section>
              <section className="section-block">
                <div className="section-heading"><div><h2>Recommended opportunities</h2><p>Roles you may be eligible to apply for</p></div><button className="text-button" onClick={() => selectTab('Drives')}>View all <span aria-hidden="true">→</span></button></div>
                <div className="drive-grid">
                  {drives.filter((drive) => isEligible(drive) && !appliedDriveIds.has(drive._id)).slice(0, 3).map((drive) => (
                    <DriveCard key={drive._id} drive={drive} user={user} applied={false} eligible onViewDetails={() => setSelectedDrive(drive)} onApply={() => act(async () => { await api('/apply/' + drive._id, 'POST'); await reload(); setMessage('Application submitted successfully.'); })} busy={busy} />
                  ))}
                  {!drives.some((drive) => isEligible(drive) && !appliedDriveIds.has(drive._id)) && (
                    <div className="empty-state"><span className="empty-icon">⌕</span><strong>Fresh opportunities are on the way</strong><p>Check back soon for drives that match your profile.</p></div>
                  )}
                </div>
              </section>
              <section className="section-block">
                <div className="section-heading"><div><h2>Recent applications</h2><p>Stay up to date with your progress</p></div><button className="text-button" onClick={() => selectTab('Applications')}>View applications <span aria-hidden="true">→</span></button></div>
                {applications.length
                  ? <ApplicationTable applications={applications.slice(0, 4)} user={user} onTakeTest={setTest} onSubmitCoding={setCodingApplication} />
                  : <EmptyState compact title="Your applications will appear here" text="Find a role that fits and submit your first application." actionLabel="Explore drives" onAction={() => selectTab('Drives')} />}
              </section>
            </>
          )}

          {tab === 'Dashboard' && user.role === 'COMPANY' && (
            <>
              <div className="metric-grid">
                <MetricCard label="Published drives" value={drives.length} note="Your active listings" icon="◫" tone="blue" />
                <MetricCard label="Total applicants" value={applications.length} note="Across all your drives" icon="♙" tone="violet" />
                <MetricCard label="Interviews" value={applications.filter((application) => application.status === 'Interview').length} note="Candidates to meet" icon="◷" tone="amber" />
                <MetricCard label="Selected" value={applications.filter((application) => application.status === 'Selected').length} note="Successful candidates" icon="✦" tone="green" />
              </div>
              <div className="dashboard-insights-grid">
                <ApplicationPipeline applications={applications} role={user.role} onSelectStatus={(status) => { setTab('Applications'); setSearch(''); setApplicationStatus(status); }} />
                <UpcomingDeadlines drives={drives} onViewAll={() => selectTab('Drives')} />
              </div>
              <section className="section-block">
                <div className="section-heading"><div><h2>Recent applicants</h2><p>Review and progress your candidates</p></div><button className="text-button" onClick={() => selectTab('Applications')}>View all applicants <span aria-hidden="true">→</span></button></div>
                {applications.length
                  ? <ApplicationTable applications={applications.slice(0, 5)} user={user} onUpdate={reload} act={act} busy={busy} onSubmitCoding={setCodingApplication} onReviewCoding={setCodingReview} />
                  : <EmptyState compact title={user.approved ? 'No applicants yet' : 'Applicants will appear after approval'} text={user.approved ? 'Applications will appear here when students apply to your drives.' : 'An administrator must approve your account before you can publish drives.'} actionLabel={user.approved ? drives.length ? 'Review your drives' : 'Create a drive' : undefined} onAction={() => selectTab(drives.length ? 'Drives' : 'Create drive')} />}
              </section>
              <section className="section-block">
                <div className="section-heading"><div><h2>Your latest drives</h2><p>Opportunities currently in your workspace</p></div><button className="text-button" onClick={() => selectTab('Drives')}>Manage drives <span aria-hidden="true">→</span></button></div>
                {drives.length
                  ? <div className="drive-grid">{drives.slice(0, 3).map((drive) => <DriveCard key={drive._id} drive={drive} user={user} onViewDetails={() => setSelectedDrive(drive)} />)}</div>
                  : <EmptyState compact title={user.approved ? 'Your first drive starts here' : 'Your account is under review'} text={user.approved ? 'Publish a placement opportunity to meet qualified students.' : 'Once approved, you can publish placement opportunities for students.'} actionLabel={user.approved ? 'Create a drive' : undefined} onAction={() => selectTab('Create drive')} />}
              </section>
            </>
          )}

          {tab === 'Dashboard' && user.role === 'ADMIN' && (
            <>
              <div className="metric-grid">
                <MetricCard label="Registered students" value={stats.students} note="Across all departments" icon="♙" tone="blue" />
                <MetricCard label="Active opportunities" value={stats.drives} note="Published placement drives" icon="◫" tone="violet" />
                <MetricCard label="Students placed" value={stats.selected} note="Confirmed selections" icon="✦" tone="green" />
                <MetricCard label="Pending approvals" value={pendingCompanies.length} note="Employer accounts to review" icon="◷" tone="amber" />
              </div>
              <AdminGrowthAnalytics months={adminMonthly} applications={applications} />
              <div className="dashboard-insights-grid">
                <ApplicationPipeline applications={applications} role={user.role} onSelectStatus={(status) => { setTab('Applications'); setSearch(''); setApplicationStatus(status); }} />
                <UpcomingDeadlines drives={drives} onViewAll={() => selectTab('Drives')} />
              </div>
              <div className="admin-dashboard-grid">
                <section className="section-block">
                  <div className="section-heading"><div><h2>Department placement</h2><p>Selected students compared with registered students</p></div><button className="text-button" onClick={() => selectTab('Statistics')}>Full report <span aria-hidden="true">→</span></button></div>
                  <DepartmentSummary departments={stats.departments || {}} />
                </section>
                <section className="section-block">
                  <div className="section-heading"><div><h2>Employer approvals</h2><p>Help new employers get started</p></div><button className="text-button" onClick={() => selectTab('Companies')}>Review all <span aria-hidden="true">→</span></button></div>
                  {pendingCompanies.slice(0, 4).map((company) => (
                    <div className="approval-row" key={company.id}>
                      <span className="avatar avatar-small">{company.name?.charAt(0)?.toUpperCase()}</span>
                      <span className="approval-copy"><strong>{company.name}</strong><small>{company.email}</small></span>
                      <button className="button button-small button-outline" disabled={busy} onClick={() => act(async () => { await api('/companies/' + company.id, 'PATCH'); await reload(); setMessage('Company approved.'); })}>Approve</button>
                    </div>
                  ))}
                  {!pendingCompanies.length && <div className="compact-empty">You’re all caught up. No pending approvals.</div>}
                </section>
              </div>
              <section className="section-block">
                <div className="section-heading"><div><h2>Latest applications</h2><p>Placement activity across the portal</p></div><button className="text-button" onClick={() => selectTab('Applications')}>View all <span aria-hidden="true">→</span></button></div>
                {applications.length
                  ? <ApplicationTable applications={applications.slice(0, 5)} user={user} onUpdate={reload} act={act} busy={busy} onSubmitCoding={setCodingApplication} onReviewCoding={setCodingReview} />
                  : <EmptyState compact title="No applications yet" text="Student applications will appear here when they apply to a placement drive." actionLabel="View drives" onAction={() => selectTab('Drives')} />}
              </section>
              <section className="section-block">
                <div className="section-heading"><div><h2>Recent placement drives</h2><p>Latest opportunities shared across the campus</p></div><button className="text-button" onClick={() => selectTab('Drives')}>View all drives <span aria-hidden="true">→</span></button></div>
                {drives.length
                  ? <div className="drive-grid">{drives.slice(0, 3).map((drive) => <DriveCard key={drive._id} drive={drive} user={user} onViewDetails={() => setSelectedDrive(drive)} />)}</div>
                  : <EmptyState compact title="No drives published" text="Create a drive to make the first opportunity available to students." actionLabel="Create a drive" onAction={() => selectTab('Create drive')} />}
              </section>
              <section className="section-block">
                <div className="section-heading"><div><h2>Employer showcase</h2><p>Fictional sample companies and roles for preview only; these are not live vacancies.</p></div><button className="text-button" onClick={() => selectTab('Drives')}>Explore all <span aria-hidden="true">→</span></button></div>
                <div className="drive-grid">
                  {sampleDrives.slice(0, 3).map((drive) => <DriveCard key={drive._id} drive={drive} user={user} applied={false} eligible={false} onViewDetails={() => setSelectedDrive(drive)} busy={busy} />)}
                </div>
              </section>
            </>
          )}

          {tab === 'Drives' && (
            <section className="content-card">
              <div className="toolbar">
                <div><h2>{user.role === 'STUDENT' ? 'Find your opportunity' : 'Placement drives'}</h2><p>Showing {filteredDrives.length} of {drives.length} {drives.length === 1 ? 'drive' : 'drives'}</p></div>
                <div className="toolbar-controls">
                  <label className="search-box"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, company or department" aria-label="Search drives" /></label>
                  <label className="filter-select"><span className="filter-label">Sort</span><select value={driveSort} onChange={(event) => setDriveSort(event.target.value)} aria-label="Sort drives">
                    <option>Newest</option><option>Deadline</option>
                  </select></label>
                  {user.role !== 'STUDENT' && user.approved && (
                    <button className="button button-primary button-small" onClick={() => selectTab('Create drive')}><span className="button-plus">+</span> Create drive</button>
                  )}
                </div>
              </div>
              <div className="filter-chips" aria-label="Filter drives">
                {driveFilterOptions.map(([filter, count]) => (
                  <button key={filter} className={`filter-chip${driveFilter === filter ? ' filter-chip-active' : ''}`} onClick={() => setDriveFilter(filter)}>
                    {filter}<span>{count}</span>
                  </button>
                ))}
              </div>
              {user.role === 'COMPANY' && !user.approved && <div className="callout callout-warning"><span className="callout-icon">◷</span><div><strong>Approval required</strong><p>Your company account must be approved before you can publish drives.</p></div></div>}
              <div className="drive-grid drive-grid-page">
                {filteredDrives.map((drive) => {
                  const applied = appliedDriveIds.has(drive._id);
                  return <DriveCard key={drive._id} drive={drive} user={user} applied={applied} eligible={isEligible(drive)} busy={busy} onViewDetails={() => setSelectedDrive(drive)} onApply={() => act(async () => { await api('/apply/' + drive._id, 'POST'); await reload(); setSelectedDrive(null); setMessage('Application submitted successfully.'); })} />;
                })}
              </div>
              {!filteredDrives.length && !(showSampleDrives && filteredSampleDrives.length > 0) && (
                <EmptyState
                  title={search || driveFilter !== 'All' ? 'No drives match these filters' : user.role === 'COMPANY' && !user.approved ? 'Your account is under review' : user.role === 'COMPANY' ? 'Your first drive starts here' : 'No drives available yet'}
                  text={search || driveFilter !== 'All' ? 'Try a different search or filter, or reset them to see all drives.' : user.role === 'COMPANY' && !user.approved ? 'You can create and manage placement drives after an administrator approves your account.' : user.role === 'COMPANY' ? 'Publish an opportunity to start receiving student applications.' : 'New placement opportunities will appear here. Check back soon.'}
                  compact={Boolean(search || driveFilter !== 'All' || user.role === 'COMPANY')}
                  actionLabel={search || driveFilter !== 'All' ? 'Clear filters' : user.role === 'COMPANY' && user.approved ? 'Create a drive' : undefined}
                  onAction={search || driveFilter !== 'All' ? () => { setSearch(''); setDriveFilter('All'); } : () => selectTab('Create drive')}
                />
              )}
              {showSampleDrives && filteredSampleDrives.length > 0 && (
                <section className="sample-showcase">
                  <div className="section-heading">
                    <div><h2>Employer showcase · sample roles</h2><p>Fictional employers for preview only. These listings are not live and do not accept applications.</p></div>
                    <span className="sample-count">{filteredSampleDrives.length} examples</span>
                  </div>
                  <div className="drive-grid drive-grid-page">
                    {filteredSampleDrives.map((drive) => <DriveCard key={drive._id} drive={drive} user={user} applied={false} eligible={false} onViewDetails={() => setSelectedDrive(drive)} busy={busy} />)}
                  </div>
                </section>
              )}
            </section>
          )}

          {tab === 'Applications' && (
            <section className="content-card">
              <div className="toolbar">
                <div><h2>{user.role === 'STUDENT' ? 'Your applications' : 'Application pipeline'}</h2><p>Showing {filteredApplications.length} of {applications.length} {applications.length === 1 ? 'application' : 'applications'}</p></div>
                <div className="toolbar-controls">
                  <label className="search-box"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search roles, companies or students" aria-label="Search applications" /></label>
                  <label className="filter-select"><span className="filter-label">Status</span><select value={applicationStatus} onChange={(event) => setApplicationStatus(event.target.value)} aria-label="Filter applications by status">
                    {['All', 'Applied', 'Interview', 'Selected', 'Rejected'].map((status) => <option key={status} value={status}>{status === 'All' ? 'All statuses' : status}</option>)}
                  </select></label>
                </div>
              </div>
              <ApplicationPipeline applications={applications} role={user.role} activeStatus={applicationStatus} onSelectStatus={setApplicationStatus} />
              <ApplicationTable applications={filteredApplications} user={user} onUpdate={reload} act={act} busy={busy} onTakeTest={setTest} onSubmitCoding={setCodingApplication} onReviewCoding={setCodingReview} />
              {!filteredApplications.length && (
                <EmptyState
                  title={search || applicationStatus !== 'All' ? 'No matching applications' : user.role === 'STUDENT' ? 'Your application list is clear' : 'No applications yet'}
                  text={search || applicationStatus !== 'All' ? 'Adjust your search or status filter to see more results.' : user.role === 'STUDENT' ? 'Explore available drives and apply to start tracking your progress here.' : 'Applications will appear here when students apply to your placement drives.'}
                  actionLabel={search || applicationStatus !== 'All' ? 'Clear filters' : user.role === 'STUDENT' ? 'Explore drives' : user.role === 'COMPANY' ? 'View drives' : undefined}
                  onAction={() => {
                    if (search || applicationStatus !== 'All') {
                      setSearch('');
                      setApplicationStatus('All');
                    } else {
                      selectTab('Drives');
                    }
                  }}
                />
              )}
            </section>
          )}

          {tab === 'Companies' && (
            <section className="content-card">
              <div className="toolbar"><div><h2>Employer accounts</h2><p>Verify organizations before they publish opportunities</p></div><span className="pill pill-neutral">{pendingCompanies.length} pending</span></div>
              <div className="company-list">
                {companies.map((company) => (
                  <div className="company-row" key={company.id}>
                    <span className="company-logo transition-transform duration-200 hover:scale-110">{company.name?.charAt(0)?.toUpperCase()}</span>
                    <div className="company-info"><strong>{company.name}</strong><span>{company.email}</span></div>
                    <StatusBadge status={company.approved ? 'Approved' : 'Pending'} />
                    {!company.approved && <button className="button button-small button-primary" disabled={busy} onClick={() => act(async () => { await api('/companies/' + company.id, 'PATCH'); await reload(); setMessage('Company approved.'); })}>Approve account</button>}
                  </div>
                ))}
              </div>
              {!companies.length && <EmptyState title="No employer accounts yet" text="New company registrations will appear here for review." />}
            </section>
          )}

          {tab === 'Statistics' && (
            <>
              <div className="metric-grid metric-grid-reports">
                <MetricCard label="Registered students" value={stats.students} note="All departments" icon="♙" tone="blue" />
                <MetricCard label="Placed students" value={stats.selected} note="Unique students selected" icon="✦" tone="green" />
                <MetricCard label="Placement rate" value={`${stats.students ? Math.round((stats.selected / stats.students) * 100) : 0}%`} note="Of registered students" icon="▥" tone="violet" />
                <MetricCard label="Placement drives" value={stats.drives} note="Published opportunities" icon="◫" tone="amber" />
              </div>
              <section className="content-card report-card">
                <div className="section-heading"><div><h2>Department breakdown</h2><p>Student outcomes by academic department</p></div></div>
                <DepartmentSummary departments={stats.departments || {}} detailed />
              </section>
            </>
          )}

          {tab === 'Create drive' && (
            <section className="content-card drive-form-card">
              {!user.approved && user.role === 'COMPANY' ? (
                <EmptyState title="Company approval required" text="Your account is pending review. Contact your campus placement administrator to approve it; drive publishing will unlock as soon as approval is complete." />
              ) : (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  const values = formValues(event);
                  if (aptitudeEnabled && !draftQuestions.length) {
                    setMessage('Add at least one aptitude question before publishing.');
                    return;
                  }
                  act(async () => {
                    await api('/drives', 'POST', {
                      ...values,
                      questions: aptitudeEnabled ? draftQuestions : [],
                      codingPrompt: codingEnabled ? draftCodingPrompt : '',
                      mockInterviewEnabled,
                      interviewQuestions: mockInterviewEnabled ? draftInterviewQuestions : [],
                    });
                    selectTab('Drives');
                    setMessage('Your placement drive is now published.');
                  });
                }}>
                  <div className="form-section-intro"><span className="eyebrow">NEW OPPORTUNITY</span><h2>Give students a reason to apply.</h2><p>Share the details students need to understand the role and check their eligibility.</p></div>
                  <div className="form-grid">
                    <label className="field-label field-span">Job title<input name="title" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="e.g. Graduate Software Engineer" required /></label>
                    <label className="field-label">Company name<input name="company" placeholder="Your organization" required /></label>
                    <label className="field-label">Minimum CGPA<input name="minCgpa" type="number" min="0" max="10" step="0.01" placeholder="e.g. 7.00" required /></label>
                    <label className="field-label">Application deadline<input name="deadline" type="datetime-local" required /></label>
                    <label className="field-label">Eligible department <span className="field-hint">(leave blank for all)</span><input name="department" placeholder="e.g. Computer Science" /></label>
                    <label className="field-label field-span">Role description<textarea name="description" rows="5" placeholder="Describe the role, responsibilities and what makes this opportunity exciting." required /></label>
                    <fieldset className="assessment-selector field-span">
                      <legend>Candidate assessment steps <span className="field-hint">(optional)</span></legend>
                      <p>Choose how you’d like to assess candidates. You can combine multiple steps.</p>
                      <div className="assessment-options">
                        <label className="assessment-option">
                          <input type="checkbox" checked={aptitudeEnabled} onChange={(event) => {
                            const enabled = event.target.checked;
                            setAptitudeEnabled(enabled);
                            setDraftQuestions(enabled ? generateAptitudeQuestions(draftTitle) : []);
                          }} />
                          <span className="assessment-option-icon">✓</span>
                          <span><strong>Aptitude quiz</strong><small>Multiple-choice questions with automatic scoring</small></span>
                        </label>
                        <label className="assessment-option">
                          <input type="checkbox" checked={codingEnabled} onChange={(event) => {
                            const enabled = event.target.checked;
                            setCodingEnabled(enabled);
                            setDraftCodingPrompt(enabled ? generateCodingPrompt(draftTitle) : '');
                          }} />
                          <span className="assessment-option-icon">{'{ }'}</span>
                          <span><strong>Coding challenge</strong><small>Collect code submissions for manual review</small></span>
                        </label>
                        <label className="assessment-option">
                          <input type="checkbox" checked={mockInterviewEnabled} onChange={(event) => {
                            const enabled = event.target.checked;
                            setMockInterviewEnabled(enabled);
                            setDraftInterviewQuestions(enabled ? generateInterviewQuestions(draftTitle) : []);
                          }} />
                          <span className="assessment-option-icon">◷</span>
                          <span><strong>Mock interview</strong><small>Schedule a practice interview with shortlisted candidates</small></span>
                        </label>
                      </div>
                    </fieldset>
                    {aptitudeEnabled && (
                      <AptitudeQuestionBuilder
                        questions={draftQuestions}
                        onChange={setDraftQuestions}
                        onGenerate={() => setDraftQuestions(generateAptitudeQuestions(draftTitle))}
                      />
                    )}
                    {codingEnabled && (
                      <div className="generated-assessment field-span">
                        <div className="builder-heading"><div><strong>Generated coding challenge</strong><small>Created from the job title. Edit it or generate a different prompt.</small></div><button type="button" className="button button-small button-outline" onClick={() => setDraftCodingPrompt(generateCodingPrompt(draftTitle))}>Generate again</button></div>
                        <label className="field-label">Challenge prompt<textarea name="codingPrompt" value={draftCodingPrompt} onChange={(event) => setDraftCodingPrompt(event.target.value)} rows="5" maxLength="10000" required /></label>
                        <span className="field-hint">Students submit code as text. It is not executed by the portal; your team reviews it manually.</span>
                      </div>
                    )}
                    {mockInterviewEnabled && (
                      <div className="generated-assessment field-span">
                        <div className="builder-heading"><div><strong>Generated interview questions</strong><small>These preparation questions are included with the drive for students.</small></div><button type="button" className="button button-small button-outline" onClick={() => setDraftInterviewQuestions(generateInterviewQuestions(draftTitle))}>Generate again</button></div>
                        <ol className="generated-question-list">
                          {draftInterviewQuestions.map((question, index) => <li key={`${question}-${index}`}>{question}</li>)}
                        </ol>
                        <div className="assessment-note">
                          <span className="assessment-note-icon">◷</span>
                          <p>After reviewing an application, choose <strong>Mock interview</strong> in the application pipeline and add the schedule or meeting link. Students will see it in their application.</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="form-actions"><button type="button" className="button button-quiet" onClick={() => selectTab('Drives')}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish placement drive'}</button></div>
                </form>
              )}
            </section>
          )}
            </>
          )}

          <DriveDetailsModal
            drive={selectedDrive}
            user={user}
            applied={selectedDrive ? appliedDriveIds.has(selectedDrive._id) : false}
            eligible={selectedDrive ? isEligible(selectedDrive) : false}
            busy={busy}
            onClose={() => setSelectedDrive(null)}
            onApply={async () => {
              if (!selectedDrive) return;
                await api('/apply/' + selectedDrive._id, 'POST');
                await reload();
                setSelectedDrive(null);
                setMessage('Application submitted successfully.');
            }}
          />

          {codingApplication && (
            <CodingSubmissionModal
              application={codingApplication}
              onClose={() => setCodingApplication(null)}
              onSubmit={async (submission) => {
                await api(`/applications/${codingApplication._id}/coding`, 'POST', { submission });
                await reload();
                setCodingApplication(null);
                setMessage('Coding challenge submitted for review.');
              }}
            />
          )}

          {codingReview && (
            <CodingReviewModal
              application={codingReview}
              onClose={() => setCodingReview(null)}
              onSubmit={async (score, feedback) => {
                await api(`/applications/${codingReview._id}/coding-review`, 'PATCH', { score, feedback });
                await reload();
                setCodingReview(null);
                setMessage('Coding challenge review saved.');
              }}
            />
          )}

          {test && (
            <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTest(null); }}>
              <form className="test-modal" onSubmit={(event) => {
                event.preventDefault();
                const values = formValues(event);
                act(async () => {
                  const result = await api('/test/' + test._id, 'POST', {
                    answers: test.drive.questions.map((_, index) => Number(values['question-' + index])),
                  });
                  setTest(null);
                  await reload();
                  setMessage(`Test submitted. Your score: ${result.score}`);
                });
              }}>
                <button type="button" className="modal-close" onClick={() => setTest(null)} aria-label="Close test">×</button>
                <span className="eyebrow">APTITUDE ASSESSMENT</span>
                <h2>{test.drive.title}</h2>
                <p className="auth-subtitle">Choose one answer for each question. You can submit this test only once.</p>
                {test.drive.questions.map((question, index) => (
                  <fieldset className="question-card" key={index}>
                    <legend>{index + 1}. {question.text}</legend>
                    {question.options.map((option, optionIndex) => (
                      <label className="radio-option" key={optionIndex}><input type="radio" name={`question-${index}`} value={optionIndex} required /><span>{option}</span></label>
                    ))}
                  </fieldset>
                ))}
                <button className="button button-primary button-wide" disabled={busy}>Submit assessment</button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
    <CampusPathGuide user={user} onNavigate={selectTab} />
    </>
  );
}

function CampusPathGuide({ user, onNavigate, onOpenAuth }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState(null);
  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setSelectedTopic(null);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  const topics = !user
    ? [
      {
        title: 'Create an account',
        summary: 'Join as a student or employer.',
        answer: 'Choose “Create an account” on the sign-in form. Students can register with their department and graduation year; employers can create a company account for administrator approval.',
        actionLabel: 'Open sign up',
        authAction: 'register',
      },
      {
        title: 'Reset a forgotten password',
        summary: 'Get a password reset link by email.',
        answer: 'Choose “Forgot password?”, enter your account email, and follow the reset link sent to your inbox. If you do not see it, check your spam folder.',
        actionLabel: 'Open password reset',
        authAction: 'forgot',
      },
    ]
    : user.role === 'STUDENT'
      ? [
        {
          title: 'Find opportunities',
          summary: 'Browse placement drives and eligibility.',
          answer: 'Open Explore drives to search and sort available roles. A drive shows its requirements and deadline; eligible students can apply from its details.',
          actionLabel: 'Open Explore drives',
          tab: 'Drives',
        },
        {
          title: 'Track applications',
          summary: 'Check status and required next steps.',
          answer: 'My applications shows each application status and any pending aptitude or coding assessment. Interview details appear there after the employer schedules one.',
          actionLabel: 'Open My applications',
          tab: 'Applications',
        },
        {
          title: 'Practise for placement',
          summary: 'Aptitude, timed mock test, coding, and interview.',
          answer: 'Practice & prep has a quick aptitude quiz, a timed mock test, a role-based coding round, and mock interview prompts. Practice results stay in the page and are not sent to employers.',
          actionLabel: 'Open Practice & prep',
          tab: 'Practice',
        },
        {
          title: 'Improve your profile',
          summary: 'Update details and manage your resume.',
          answer: 'Open My profile to add your headline and skills, complete your student details, or upload a resume for profile matching.',
          actionLabel: 'Open My profile',
          tab: 'Profile',
        },
      ]
      : user.role === 'COMPANY'
        ? [
          {
            title: user.approved ? 'Create a placement drive' : 'Company approval',
            summary: user.approved ? 'Publish an opportunity for students.' : 'Understand what unlocks drive publishing.',
            answer: user.approved
              ? 'Open Create a drive, enter the role and eligibility details, and choose any assessment steps before publishing.'
              : 'An administrator must approve your company account before you can publish drives. You can review your company profile while approval is pending.',
            actionLabel: user.approved ? 'Open Create a drive' : 'Open Company profile',
            tab: user.approved ? 'Create drive' : 'Profile',
          },
          {
            title: 'Review applicants',
            summary: 'Update candidate status and next steps.',
            answer: 'Applicants lists candidates for your drives. Review submitted aptitude and coding assessments, then update an application to schedule an interview.',
            actionLabel: 'Open Applicants',
            tab: 'Applications',
          },
          {
            title: 'Manage your drives',
            summary: 'See the opportunities you have published.',
            answer: 'Open My drives to review your placement listings and their application activity.',
            actionLabel: 'Open My drives',
            tab: 'Drives',
          },
        ]
        : [
          {
            title: 'Approve companies',
            summary: 'Review employer accounts waiting for approval.',
            answer: 'Open Company approvals to review pending company accounts. Approving an account allows that employer to publish placement drives.',
            actionLabel: 'Open Company approvals',
            tab: 'Companies',
          },
          {
            title: 'Manage drives and applications',
            summary: 'Review campus-wide placement activity.',
            answer: 'Use All drives to inspect published opportunities and Applications to review student progress across the portal.',
            actionLabel: 'Open Applications',
            tab: 'Applications',
          },
          {
            title: 'View placement reports',
            summary: 'See placement outcomes by department.',
            answer: 'Open Placement reports for the current placement overview and department breakdown.',
            actionLabel: 'Open Placement reports',
            tab: 'Statistics',
          },
        ];

  const openTopic = (topic) => {
    setIsOpen(false);
    setSelectedTopic(null);
    if (topic.tab) onNavigate(topic.tab);
    if (topic.authAction) onOpenAuth(topic.authAction);
  };

  return (
    <>
      <button
        className="guide-launcher"
        aria-expanded={isOpen}
        aria-controls="campuspath-guide-panel"
        onClick={() => {
          setIsOpen((open) => !open);
          setSelectedTopic(null);
        }}
      >
        <span className="guide-launcher-icon" aria-hidden="true">✦</span>
        <span>Help guide</span>
      </button>
      {isOpen && (
        <section className="guide-panel" id="campuspath-guide-panel" role="dialog" aria-modal="false" aria-labelledby="campuspath-guide-title">
          <header className="guide-panel-header">
            <span className="guide-panel-mark" aria-hidden="true">C</span>
            <span className="guide-panel-heading">
              <strong id="campuspath-guide-title" role="heading" aria-level="2">CampusPath Guide</strong>
            </span>
            <button className="guide-close" aria-label="Close help guide" onClick={() => { setIsOpen(false); setSelectedTopic(null); }}>×</button>
          </header>
          <div className="guide-panel-body">
            {selectedTopic ? (
              <div className="guide-answer">
                <button className="guide-back" onClick={() => setSelectedTopic(null)}>← All topics</button>
                <h3>{selectedTopic.title}</h3>
                <p>{selectedTopic.answer}</p>
                <button className="button button-primary" onClick={() => openTopic(selectedTopic)}>
                  {selectedTopic.actionLabel} <span aria-hidden="true">→</span>
                </button>
              </div>
            ) : (
              <>
                <p className="guide-intro">{user ? `Hi ${user.name?.split(' ')[0] || 'there'}! Choose a topic and I’ll point you to the right place.` : 'Need a hand getting started? Choose a topic for a quick guide.'}</p>
                <div className="guide-topic-list">
                  {topics.map((topic) => (
                    <button className="guide-topic" key={topic.title} onClick={() => setSelectedTopic(topic)}>
                      <span><strong>{topic.title}</strong><small>{topic.summary}</small></span>
                      <span className="guide-topic-arrow" aria-hidden="true">→</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function StudentPractice({ user }) {
  const [stage, setStage] = useState('hub');
  const [mode, setMode] = useState('');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [codingPrompt, setCodingPrompt] = useState('');
  const [codeResponse, setCodeResponse] = useState('');
  const [codingLanguage, setCodingLanguage] = useState('JavaScript');
  const targetRole = user.headline?.trim() || 'graduate role';
  const score = questions.reduce(
    (total, question, index) => total + (answers[index] === question.answer ? 1 : 0),
    0,
  );

  useEffect(() => {
    const timedMockTest = stage === 'quiz' && mode === 'mock';
    const timedCodingRound = stage === 'coding' && mode === 'coding';
    if (!timedMockTest && !timedCodingRound) return undefined;
    const timer = window.setInterval(() => {
      setSecondsLeft((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, mode]);

  useEffect(() => {
    const timedPractice = (stage === 'quiz' && mode === 'mock')
      || (stage === 'coding' && mode === 'coding');
    if (timedPractice && secondsLeft === 0) setStage('result');
  }, [mode, secondsLeft, stage]);

  const startPractice = (nextMode) => {
    setMode(nextMode);
    setAnswers({});
    setQuestionIndex(0);
    if (nextMode === 'interview') {
      setQuestions(generateInterviewQuestions(targetRole));
      setStage('interview');
      return;
    }
    if (nextMode === 'coding') {
      setQuestions([]);
      setCodingPrompt(generateCodingPrompt(targetRole));
      setCodeResponse('');
      setCodingLanguage('JavaScript');
      setSecondsLeft(30 * 60);
      setStage('coding');
      return;
    }
    setQuestions(nextMode === 'mock'
      ? generateMockTestQuestions(targetRole)
      : generateAptitudeQuestions(targetRole));
    setSecondsLeft(20 * 60);
    setStage('quiz');
  };

  const returnToHub = () => {
    setStage('hub');
    setMode('');
    setAnswers({});
    setQuestions([]);
    setQuestionIndex(0);
    setCodingPrompt('');
    setCodeResponse('');
  };

  const updateAnswer = (index, value) => {
    setAnswers((current) => ({ ...current, [index]: value }));
  };

  const formatTime = (time) => `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;

  if (stage === 'hub') {
    return (
      <section className="practice-page">
        <div className="practice-hero">
          <div>
            <span className="banner-kicker">STUDENT PRACTICE STUDIO</span>
            <h2>Get ready for your next opportunity.</h2>
            <p>Build confidence with self-paced practice. Your answers and scores stay private and are not sent to employers.</p>
          </div>
          <span className="practice-hero-icon" aria-hidden="true">✦</span>
        </div>
        <div className="practice-card-grid">
          <article className="practice-card">
            <span className="practice-card-icon practice-icon-aptitude" aria-hidden="true">01</span>
            <span className="practice-card-kicker">QUICK PRACTICE</span>
            <h3>Aptitude practice</h3>
            <p>Try five quantitative and logical reasoning questions, then review your answers.</p>
            <div className="practice-card-meta"><span>5 questions</span><span>Self-paced</span></div>
            <button className="button button-primary" onClick={() => startPractice('aptitude')}>Start aptitude test <span aria-hidden="true">→</span></button>
          </article>
          <article className="practice-card">
            <span className="practice-card-icon practice-icon-mock" aria-hidden="true">02</span>
            <span className="practice-card-kicker">BEAT THE CLOCK</span>
            <h3>Timed mock test</h3>
            <p>Take a longer placement-style quiz and see your score when you finish.</p>
            <div className="practice-card-meta"><span>10 questions</span><span>20 minutes</span></div>
            <button className="button button-primary" onClick={() => startPractice('mock')}>Start mock test <span aria-hidden="true">→</span></button>
          </article>
          <article className="practice-card">
            <span className="practice-card-icon practice-icon-interview" aria-hidden="true">03</span>
            <span className="practice-card-kicker">SPEAK WITH CONFIDENCE</span>
            <h3>Mock interview</h3>
            <p>Rehearse role-aware interview prompts one at a time and reflect on your answers.</p>
            <div className="practice-card-meta"><span>7 prompts</span><span>Private practice</span></div>
            <button className="button button-primary" onClick={() => startPractice('interview')}>Start mock interview <span aria-hidden="true">→</span></button>
          </article>
          <article className="practice-card">
            <span className="practice-card-icon practice-icon-coding" aria-hidden="true">{'{ }'}</span>
            <span className="practice-card-kicker">BUILD A SOLUTION</span>
            <h3>Coding round</h3>
            <p>Solve a role-based coding prompt in your preferred language, at your own pace.</p>
            <div className="practice-card-meta"><span>1 challenge</span><span>30 minutes</span></div>
            <button className="button button-primary" onClick={() => startPractice('coding')}>Start coding round <span aria-hidden="true">→</span></button>
          </article>
        </div>
        <div className="practice-privacy-note" role="note">
          <span aria-hidden="true">◉</span>
          <p><strong>Your practice is private.</strong> Quiz scores, interview notes, and code are only kept in this page while it is open; they are not saved to your profile or shared with employers.</p>
        </div>
      </section>
    );
  }

  if (stage === 'result') {
    return (
      <section className="practice-page">
        <div className="practice-session">
          <div className="practice-session-top">
            <div>
              <span className="practice-card-kicker">{mode === 'interview' ? 'SESSION COMPLETE' : 'PRACTICE COMPLETE'}</span>
              <h2>{mode === 'interview' ? 'Mock interview complete' : mode === 'coding' ? 'Coding round complete' : mode === 'mock' ? 'Mock test results' : 'Aptitude test results'}</h2>
              <p>{mode === 'interview'
                ? 'You worked through all seven prompts. Use the notes below to reflect on your responses.'
                : mode === 'coding'
                  ? `Your solution is ready for self-review${secondsLeft === 0 ? ' · time is up' : ''}. It was not executed, saved, or sent anywhere.`
                  : `${score} of ${questions.length} correct${mode === 'mock' && secondsLeft === 0 ? ' · time is up' : ''}. Review each answer to see what to revisit.`}</p>
            </div>
            {mode !== 'interview' && mode !== 'coding' && <strong className="practice-score">{score}<span>/{questions.length}</span></strong>}
          </div>
          {mode === 'interview' ? (
            <details className="practice-review-details">
              <summary>Review interview prompts and notes</summary>
              <ol className="practice-review-list">
                {questions.map((question, index) => (
                  <li key={question}>
                    <strong>{question}</strong>
                    <p>{answers[index]?.trim() || 'No written note. You can still practise answering this prompt aloud.'}</p>
                  </li>
                ))}
              </ol>
            </details>
          ) : mode === 'coding' ? (
            <>
              <div className="practice-self-review">
                <strong>Before you finish, check your solution</strong>
                <ul>
                  <li>Walk through a normal case and an edge case.</li>
                  <li>Check empty or invalid input where it applies.</li>
                  <li>Be ready to explain your approach and its complexity.</li>
                </ul>
              </div>
              <details className="practice-review-details">
                <summary>Review your code</summary>
                <pre className="practice-code-preview">{codeResponse.trim() || 'No code was entered for this round.'}</pre>
              </details>
            </>
          ) : (
            <ol className="practice-review-list">
              {questions.map((question, index) => (
                <li key={question.text}>
                  <strong>{question.text}</strong>
                  <p>Your answer: {answers[index] == null ? 'Not answered' : question.options[answers[index]]}</p>
                  <p className={answers[index] === question.answer ? 'practice-correct-answer' : 'practice-review-answer'}>
                    {answers[index] === question.answer ? 'Correct' : 'Correct answer'}: {question.options[question.answer]}
                  </p>
                </li>
              ))}
            </ol>
          )}
          {mode === 'interview' && (
            <div className="practice-self-review">
              <strong>Quick self-review</strong>
              <span>Did you give a clear example, explain your own actions, and share what you learned?</span>
            </div>
          )}
          <div className="practice-session-actions">
            <button className="button button-outline" onClick={returnToHub}>Back to practice</button>
            <button className="button button-primary" onClick={() => startPractice(mode)}>Try again</button>
          </div>
        </div>
      </section>
    );
  }

  if (stage === 'interview') {
    const question = questions[questionIndex];
    return (
      <section className="practice-page">
        <div className="practice-session">
          <div className="practice-session-top">
            <div>
              <span className="practice-card-kicker">MOCK INTERVIEW · {targetRole.toUpperCase()}</span>
              <h2>Take a moment to think it through.</h2>
            </div>
            <div className="practice-header-actions">
              <strong className="practice-progress-label">{questionIndex + 1} <span>/ {questions.length}</span></strong>
              <button className="text-button" onClick={returnToHub}>Exit practice</button>
            </div>
          </div>
          <div className="practice-progress-track" role="progressbar" aria-valuenow={questionIndex + 1} aria-valuemin={1} aria-valuemax={questions.length} aria-label={`Interview question ${questionIndex + 1} of ${questions.length}`}>
            <span style={{ width: `${((questionIndex + 1) / questions.length) * 100}%` }} />
          </div>
          <fieldset className="practice-interview-question">
            <legend>Question {questionIndex + 1}</legend>
            <p>{question}</p>
            <label className="field-label">
              Your response <span className="field-hint">(write it down or practise aloud)</span>
              <textarea
                value={answers[questionIndex] || ''}
                onChange={(event) => updateAnswer(questionIndex, event.target.value)}
                maxLength={1500}
                rows={5}
                placeholder="Organize your thoughts, then answer in your own words…"
              />
            </label>
          </fieldset>
          <div className="practice-session-actions">
            <button className="button button-outline" disabled={questionIndex === 0} onClick={() => setQuestionIndex((index) => index - 1)}>Previous</button>
            {questionIndex < questions.length - 1
              ? <button className="button button-primary" onClick={() => setQuestionIndex((index) => index + 1)}>Next question <span aria-hidden="true">→</span></button>
              : <button className="button button-primary" onClick={() => setStage('result')}>Finish interview practice</button>}
          </div>
          <p className="practice-session-note">Your notes stay on this page and are not submitted or saved.</p>
        </div>
      </section>
    );
  }

  if (stage === 'coding') {
    return (
      <section className="practice-page">
        <div className="practice-session">
          <div className="practice-session-top">
            <div>
              <span className="practice-card-kicker">CODING ROUND · {targetRole.toUpperCase()}</span>
              <h2>Work through the challenge.</h2>
              <p>Choose a language, write your solution, and leave time to review it.</p>
            </div>
            <div className="practice-header-actions">
              <div className={`practice-clock${secondsLeft < 60 ? ' practice-clock-low' : ''}`} aria-live="polite">
                {formatTime(secondsLeft)}
              </div>
              <button className="text-button" onClick={returnToHub}>Exit practice</button>
            </div>
          </div>
          <div className="challenge-prompt practice-coding-prompt">
            <strong>Challenge prompt</strong>
            <p>{codingPrompt}</p>
          </div>
          <label className="field-label practice-language">
            Programming language
            <select value={codingLanguage} onChange={(event) => setCodingLanguage(event.target.value)}>
              <option>JavaScript</option>
              <option>Python</option>
              <option>Java</option>
              <option>C++</option>
            </select>
          </label>
          <label className="field-label practice-code-label">
            Your solution
            <textarea
              className="practice-code-input"
              value={codeResponse}
              onChange={(event) => setCodeResponse(event.target.value)}
              maxLength={12000}
              rows={12}
              spellCheck="false"
              placeholder="Write your solution here…"
            />
          </label>
          <div className="practice-code-footer">
            <span>{codeResponse.length.toLocaleString()} / 12,000 characters · {codingLanguage}</span>
            <span>Your code stays in this page and is not executed.</span>
          </div>
          <div className="practice-session-actions">
            <button className="button button-outline" onClick={returnToHub}>Exit to practice</button>
            <button className="button button-primary" onClick={() => setStage('result')}>Finish coding round</button>
          </div>
        </div>
      </section>
    );
  }

  const question = questions[questionIndex];
  return (
    <section className="practice-page">
      <div className="practice-session">
        <div className="practice-session-top">
          <div>
            <span className="practice-card-kicker">{mode === 'mock' ? 'TIMED PLACEMENT PRACTICE' : 'QUICK PRACTICE'}</span>
            <h2>{mode === 'mock' ? 'Timed mock test' : 'Aptitude practice'}</h2>
          </div>
          <div className="practice-header-actions">
            <div className={`practice-clock${secondsLeft < 60 && mode === 'mock' ? ' practice-clock-low' : ''}`} aria-live="polite">
              {mode === 'mock' ? formatTime(secondsLeft) : 'SELF-PACED'}
            </div>
            <button className="text-button" onClick={returnToHub}>Exit practice</button>
          </div>
        </div>
        <div className="practice-progress-copy">Question {questionIndex + 1} of {questions.length}</div>
        <div className="practice-progress-track" role="progressbar" aria-valuenow={questionIndex + 1} aria-valuemin={1} aria-valuemax={questions.length} aria-label={`Test question ${questionIndex + 1} of ${questions.length}`}>
          <span style={{ width: `${((questionIndex + 1) / questions.length) * 100}%` }} />
        </div>
        <fieldset className="question-card practice-quiz-question">
          <legend>{questionIndex + 1}. {question.text}</legend>
          {question.options.map((option, optionIndex) => (
            <label className="radio-option" key={option}>
              <input
                type="radio"
                name={`practice-question-${questionIndex}`}
                checked={answers[questionIndex] === optionIndex}
                onChange={() => updateAnswer(questionIndex, optionIndex)}
              />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
        <div className="practice-session-actions">
          <button className="button button-outline" disabled={questionIndex === 0} onClick={() => setQuestionIndex((index) => index - 1)}>Previous</button>
          {questionIndex < questions.length - 1
            ? <button className="button button-primary" onClick={() => setQuestionIndex((index) => index + 1)}>Next question <span aria-hidden="true">→</span></button>
            : <button className="button button-primary" onClick={() => setStage('result')}>Finish {mode === 'mock' ? 'mock test' : 'aptitude test'}</button>}
        </div>
        {mode === 'mock' && <p className="practice-session-note">Unanswered questions count as incorrect. The test will finish when the timer reaches zero.</p>}
      </div>
    </section>
  );
}

function AptitudeQuestionBuilder({ questions, onChange, onGenerate }) {
  const [text, setText] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [answer, setAnswer] = useState(0);
  const [error, setError] = useState('');

  const addQuestion = () => {
    const cleanOptions = options.map((option) => option.trim());
    if (!text.trim() || cleanOptions.some((option) => !option)) {
      setError('Add the question text and fill in every answer choice.');
      return;
    }
    onChange([...questions, { text: text.trim(), options: cleanOptions, answer }]);
    setText('');
    setOptions(['', '']);
    setAnswer(0);
    setError('');
  };

  return (
    <div className="question-builder field-span">
      <div className="builder-heading"><div><strong>Generated aptitude questions</strong><small>Auto-created when enabled; add your own or regenerate this set.</small></div><div className="builder-heading-actions"><span className="builder-count">{questions.length} added</span><button type="button" className="button button-small button-outline" onClick={onGenerate}>Generate again</button></div></div>
      <label className="field-label">Question<input value={text} onChange={(event) => setText(event.target.value)} placeholder="e.g. Which data structure uses FIFO order?" /></label>
      <div className="builder-options">
        {options.map((option, index) => (
          <div className="builder-option" key={index}>
            <label className="correct-answer" title="Mark as correct answer">
              <input type="radio" name="correct-aptitude-answer" checked={answer === index} onChange={() => setAnswer(index)} aria-label={`Mark choice ${index + 1} as correct`} />
              <span>{index + 1}</span>
            </label>
            <input value={option} onChange={(event) => setOptions(options.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={`Answer choice ${index + 1}`} aria-label={`Answer choice ${index + 1}`} />
            {options.length > 2 && <button type="button" className="remove-option" onClick={() => { setOptions(options.filter((_, itemIndex) => itemIndex !== index)); setAnswer((current) => current >= index ? Math.max(0, current - 1) : current); }} aria-label={`Remove choice ${index + 1}`}>×</button>}
          </div>
        ))}
      </div>
      <div className="builder-actions">
        {options.length < 4 && <button type="button" className="text-button" onClick={() => setOptions([...options, ''])}>+ Add answer choice</button>}
        <button type="button" className="button button-small button-outline" onClick={addQuestion}>Add question</button>
      </div>
      {error && <p className="builder-error" role="alert">{error}</p>}
      {questions.length > 0 && (
        <ol className="question-list">
          {questions.map((question, index) => (
            <li key={`${question.text}-${index}`}>
              <span><strong>{question.text}</strong><small>{question.options.length} choices · correct answer: {question.options[question.answer]}</small></span>
              <button type="button" className="remove-option" onClick={() => onChange(questions.filter((_, questionIndex) => questionIndex !== index))} aria-label={`Remove question ${index + 1}`}>×</button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function CodingSubmissionModal({ application, onClose, onSubmit }) {
  const [submission, setSubmission] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(submission);
    } catch (submitError) {
      setError(submitError.message || 'Could not submit your coding challenge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="assessment-modal" role="dialog" aria-modal="true" aria-labelledby="coding-submit-title" onSubmit={submit}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close coding challenge">×</button>
        <span className="eyebrow">CODING CHALLENGE · {application.drive?.company}</span>
        <h2 id="coding-submit-title">{application.drive?.title}</h2>
        <div className="challenge-prompt"><strong>Problem statement</strong><p>{application.drive?.codingPrompt}</p></div>
        <label className="field-label">Your code or solution<textarea value={submission} onChange={(event) => setSubmission(event.target.value)} maxLength={20000} rows="10" placeholder="Paste your code or explain your solution here…" required /></label>
        <div className="submission-meta"><span>Up to 20,000 characters · Your company reviews this manually</span><span>{submission.length}/20,000</span></div>
        {error && <div className="details-notice details-error" role="alert">{error}</div>}
        <div className="details-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={submitting || !submission.trim()}>{submitting ? 'Submitting…' : 'Submit solution'}</button></div>
      </form>
    </div>
  );
}

function CodingReviewModal({ application, onClose, onSubmit }) {
  const [score, setScore] = useState(application.codingScore ?? '');
  const [feedback, setFeedback] = useState(application.codingFeedback || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit(Number(score), feedback);
    } catch (submitError) {
      setError(submitError.message || 'Could not save the coding review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="assessment-modal" role="dialog" aria-modal="true" aria-labelledby="coding-review-title" onSubmit={submit}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close coding review">×</button>
        <span className="eyebrow">MANUAL CODING REVIEW · {application.student?.name}</span>
        <h2 id="coding-review-title">{application.drive?.title}</h2>
        <div className="challenge-prompt"><strong>Challenge</strong><p>{application.drive?.codingPrompt}</p></div>
        <div className="submission-code"><strong>Candidate submission</strong><pre>{application.codingSubmission}</pre></div>
        <label className="field-label">Score out of 100<input type="number" min="0" max="100" step="1" value={score} onChange={(event) => setScore(event.target.value)} required /></label>
        <label className="field-label">Feedback <span className="field-hint">(optional)</span><textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={2000} rows="3" placeholder="Share clear, constructive feedback with the candidate." /></label>
        {error && <div className="details-notice details-error" role="alert">{error}</div>}
        <div className="details-actions"><button type="button" className="button button-quiet" onClick={onClose}>Close</button><button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save review'}</button></div>
      </form>
    </div>
  );
}

function MetricCard({ label, value, note, icon, tone }) {
  return (
    <article className="metric-card transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
      <div className={`metric-icon metric-${tone}`} aria-hidden="true">{icon}</div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-note">{note}</span>
    </article>
  );
}

function StatusBadge({ status }) {
  return <span className={`status-badge status-${String(status).toLowerCase()}`}>{status}</span>;
}

function ApplicationPipeline({ applications, role, activeStatus = 'All', onSelectStatus }) {
  const stages = ['Applied', 'Interview', 'Selected', 'Rejected'];
  const counts = Object.fromEntries(
    stages.map((stage) => [stage, applications.filter((application) => application.status === stage).length]),
  );
  const total = applications.length;
  const title = role === 'STUDENT'
    ? 'Your application journey'
    : role === 'COMPANY'
      ? 'Hiring pipeline'
      : 'Placement pipeline';

  return (
    <section className="insight-panel pipeline-panel">
      <div className="insight-heading">
        <div><h2>{title}</h2><p>{total ? `${total} applications across every stage` : 'Your application activity at a glance'}</p></div>
        <span className="insight-total">{total}</span>
      </div>
      <div className={`pipeline-bar${total ? '' : ' pipeline-bar-empty'}`} aria-label={`${total} total applications`}>
        {stages.map((stage) => counts[stage] > 0 && (
          <span key={stage} className={`pipeline-segment pipeline-${stage.toLowerCase()}`} style={{ width: `${(counts[stage] / total) * 100}%` }} />
        ))}
      </div>
      <div className="pipeline-stages">
        {stages.map((stage) => (
          <button key={stage} className={`pipeline-stage${activeStatus === stage ? ' pipeline-stage-active' : ''}`} onClick={() => onSelectStatus(stage)}>
            <span className={`pipeline-dot pipeline-dot-${stage.toLowerCase()}`} />
            <span>{stage}</span>
            <strong>{counts[stage]}</strong>
          </button>
        ))}
      </div>
      {!total && <p className="pipeline-empty-note">New applications will be organized here as they come in.</p>}
    </section>
  );
}

function UpcomingDeadlines({ drives, onViewAll }) {
  const upcoming = drives
    .filter((drive) => new Date(drive.deadline).getTime() > Date.now())
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 4);

  return (
    <section className="insight-panel deadlines-panel">
      <div className="insight-heading">
        <div><h2>Coming up</h2><p>Upcoming placement deadlines</p></div>
        <button className="text-button" onClick={onViewAll}>All drives <span aria-hidden="true">→</span></button>
      </div>
      {upcoming.length ? (
        <div className="deadline-list">
          {upcoming.map((drive) => {
            const daysLeft = Math.ceil((new Date(drive.deadline).getTime() - Date.now()) / 86400000);
            return (
              <div className="deadline-item" key={drive._id}>
                <span className={`deadline-date${daysLeft <= 3 ? ' deadline-date-soon' : ''}`}>
                  <strong>{new Date(drive.deadline).toLocaleDateString(undefined, { day: '2-digit' })}</strong>
                  <small>{new Date(drive.deadline).toLocaleDateString(undefined, { month: 'short' })}</small>
                </span>
                <span className="deadline-copy"><strong>{drive.title}</strong><small>{drive.company} · {dateLabel(drive.deadline)}</small></span>
                <span className={`deadline-countdown${daysLeft <= 3 ? ' countdown-soon' : ''}`}>{daysLeft === 1 ? '1 day' : `${daysLeft} days`}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="deadline-empty"><span aria-hidden="true">✓</span><strong>You’re all caught up</strong><small>No upcoming drive deadlines right now.</small></div>
      )}
    </section>
  );
}

function DriveCard({ drive, user, applied, eligible, onApply, onViewDetails, busy }) {
  const deadlinePassed = new Date(drive.deadline).getTime() <= Date.now();
  const eligibilityReason = drive.isSample || user.role !== 'STUDENT' || eligible || applied
    ? ''
    : deadlinePassed
      ? 'Applications for this drive are closed.'
      : Number(user.cgpa) < Number(drive.minCgpa)
        ? `This role requires a CGPA of ${drive.minCgpa} or higher.`
        : drive.department && drive.department.toLowerCase() !== user.department?.toLowerCase()
          ? `This role is open to ${drive.department} students.`
          : 'Your profile does not meet the eligibility requirements.';
  return (
    <article className="drive-card">
      <div className="drive-card-top">
        <span className={`company-logo${drive.logoTheme ? ` company-logo-${drive.logoTheme}` : ''} transition-transform duration-200 hover:scale-110`}>{drive.logoMonogram || drive.company?.charAt(0)?.toUpperCase() || 'C'}</span>
        <div className="drive-card-status">
          {drive.isSample && <span className="sample-badge">Sample</span>}
          <span className={`deadline-label${deadlinePassed ? ' deadline-closed' : ''}`}>
            {deadlinePassed ? 'Closed' : `Closes ${dateLabel(drive.deadline)}`}
          </span>
        </div>
      </div>
      <h3>{drive.title}</h3>
      <p className="drive-company">{drive.company}</p>
      <p className="drive-description">{drive.description}</p>
      <div className="drive-tags">
        <span>CGPA {drive.minCgpa}+</span><span>{drive.department || 'All departments'}</span>
        {drive.questions?.length > 0 && <span>Aptitude quiz</span>}
        {drive.codingPrompt && <span>Coding challenge</span>}
        {drive.mockInterviewEnabled && <span>Mock interview</span>}
      </div>
      {eligibilityReason && <p className="drive-eligibility">{eligibilityReason}</p>}
      <div className="drive-card-bottom">
        <span className="drive-deadline">Deadline <strong>{dateLabel(drive.deadline)}</strong></span>
        <div className="drive-card-actions">
          <button className="button button-small button-outline" onClick={onViewDetails}>Details</button>
          {user.role === 'STUDENT' && (
            <button
              className={`button ${applied ? 'button-applied' : 'button-primary'} button-small`}
              disabled={drive.isSample || busy || applied || !eligible}
              onClick={onApply}
              title={drive.isSample ? 'Sample listings are for preview only.' : !eligible && !applied ? eligibilityReason : undefined}
            >
              {drive.isSample ? 'Sample only' : applied ? 'Applied ✓' : eligible ? 'Apply' : 'Not eligible'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function DriveDetailsModal({ drive, user, applied, eligible, onClose, onApply }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const deadlinePassed = drive ? new Date(drive.deadline).getTime() <= Date.now() : false;
  const reason = drive?.isSample
    ? 'This is a fictional sample listing for preview only. Applications are not accepted.'
    : deadlinePassed
    ? 'Applications for this drive are closed.'
    : Number(user.cgpa) < Number(drive?.minCgpa)
      ? `This role requires a CGPA of ${drive.minCgpa} or higher.`
      : drive?.department && drive.department.toLowerCase() !== user.department?.toLowerCase()
        ? `This role is open to ${drive.department} students.`
        : '';

  const submitApplication = async () => {
    setSubmitting(true);
    setError('');
    try {
      await onApply();
    } catch (applyError) {
      setError(applyError.message || 'Could not submit your application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={Boolean(drive)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content className="animated-dialog-content">
          {drive && (
            <section className="drive-details-modal">
              <button type="button" className="modal-close" onClick={onClose} aria-label="Close drive details">×</button>
              <div className="details-company">
                <span className={`company-logo${drive.logoTheme ? ` company-logo-${drive.logoTheme}` : ''}`}>{drive.logoMonogram || drive.company?.charAt(0)?.toUpperCase() || 'C'}</span>
                <div><span className="eyebrow">PLACEMENT OPPORTUNITY</span><strong>{drive.company}</strong></div>
                <span className={`deadline-label${deadlinePassed ? ' deadline-closed' : ''}`}>{deadlinePassed ? 'Closed' : `Closes ${dateLabel(drive.deadline)}`}</span>
              </div>
              <Dialog.Title className="drive-details-title">{drive.title}</Dialog.Title>
              <Dialog.Description className="visually-hidden">Placement drive details and application eligibility.</Dialog.Description>
              {drive.isSample && <div className="details-notice">Sample listing only · fictional employer · applications are disabled.</div>}
              <div className="details-tags"><span>Minimum CGPA <strong>{drive.minCgpa}</strong></span><span>Department <strong>{drive.department || 'All departments'}</strong></span></div>
              <section className="details-section">
                <h3>About the role</h3>
                <p className="details-description">{drive.description}</p>
              </section>
              <section className="details-section details-facts">
                <div><span>Application deadline</span><strong>{new Date(drive.deadline).toLocaleString()}</strong></div>
                <div><span>Assessment steps</span><strong>{[
                  drive.questions?.length ? `Aptitude quiz (${drive.questions.length})` : null,
                  drive.codingPrompt ? 'Coding challenge' : null,
                  drive.mockInterviewEnabled ? 'Mock interview' : null,
                ].filter(Boolean).join(' · ') || 'No additional assessment'}</strong></div>
                {user.role === 'STUDENT' && <div><span>Your profile</span><strong>{user.department || 'Department not set'} · CGPA {user.cgpa ?? '—'}</strong></div>}
              </section>
              {drive.codingPrompt && <section className="details-section"><h3>Coding challenge</h3><p className="details-description">{drive.codingPrompt}</p><small className="field-hint">Submissions are reviewed manually and are not executed by the portal.</small></section>}
              {drive.mockInterviewEnabled && drive.interviewQuestions?.length > 0 && (
                <section className="details-section">
                  <h3>Interview preparation questions</h3>
                  <p className="details-description">Use these automatically generated questions to prepare for the interview.</p>
                  <ol className="generated-question-list">
                    {drive.interviewQuestions.map((question, index) => <li key={`${question}-${index}`}>{question}</li>)}
                  </ol>
                </section>
              )}
              {applied && <div className="details-notice details-success">You’ve already applied to this placement drive.</div>}
              {user.role === 'STUDENT' && !drive.isSample && !eligible && !applied && <div className="details-notice">{reason || 'Your profile does not meet the eligibility requirements.'}</div>}
              {error && <div className="details-notice details-error" role="alert">{error}</div>}
              <div className="details-actions">
                <button type="button" className="button button-quiet" onClick={onClose}>Close</button>
                {user.role === 'STUDENT' && (
                  <button type="button" className="button button-primary" disabled={drive.isSample || submitting || applied || !eligible} onClick={submitApplication}>
                    {drive.isSample ? 'Sample only' : submitting ? 'Applying…' : applied ? 'Application submitted ✓' : eligible ? 'Apply for this role' : 'Not eligible'}
                  </button>
                )}
              </div>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ApplicationTable({ applications, user, onUpdate, act, busy, onTakeTest, onSubmitCoding, onReviewCoding }) {
  if (!applications.length) return null;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr>
          <th>Opportunity</th>
          {user.role !== 'STUDENT' && <th>Student</th>}
          <th>Status</th><th>Aptitude</th><th>Coding challenge</th><th>Next step</th>
        </tr></thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application._id}>
              <td><strong>{application.drive?.title || 'Drive unavailable'}</strong><small>{application.drive?.company || 'Company details unavailable'}</small></td>
              {user.role !== 'STUDENT' && <td><strong>{application.student?.name || 'Student profile unavailable'}</strong><small>{application.student?.department || 'Department not provided'}</small></td>}
              <td><StatusBadge status={application.status || 'Unknown'} /></td>
              <td>{application.drive?.questions?.length
                ? application.score == null ? <span className="assessment-pending">Not taken</span> : `${application.score}/${application.drive.questions.length}`
                : <span className="muted-text">Not included</span>}</td>
              <td>{application.drive?.codingPrompt
                ? user.role === 'STUDENT'
                  ? application.codingScore != null
                    ? <span className="coding-result"><strong className="assessment-reviewed">{application.codingScore}/100 reviewed</strong>{application.codingFeedback && <small>{application.codingFeedback}</small>}</span>
                    : application.codingSubmission
                      ? <span className="assessment-pending">Submitted · awaiting review</span>
                      : <span className="assessment-pending">Not submitted</span>
                  : application.codingScore != null
                    ? <span className="assessment-reviewed">{application.codingScore}/100</span>
                    : application.codingSubmission
                      ? <button className="button button-small button-outline" onClick={() => onReviewCoding(application)}>Review submission</button>
                      : <span className="assessment-pending">Awaiting submission</span>
                : <span className="muted-text">Not included</span>}</td>
              {user.role !== 'STUDENT' && (
                <td>
                  {application.status === 'Applied' || application.status === 'Interview' ? (
                    <form className="table-action" onSubmit={(event) => {
                      event.preventDefault();
                      const values = formValues(event);
                      act(async () => {
                        await api('/applications/' + application._id, 'PATCH', values);
                        await onUpdate();
                      });
                    }}>
                      <select name="status" aria-label="Update application status">
                        {(application.status === 'Applied' ? ['Interview', 'Rejected'] : ['Selected', 'Rejected']).map((status) => <option key={status}>{status}</option>)}
                      </select>
                      {application.status === 'Interview' && (
                        <span className="interview-schedule-summary">{application.interviewType === 'MOCK_INTERVIEW' ? 'Mock interview' : 'Interview'}: {application.interview || 'Schedule not provided yet'}</span>
                      )}
                      {application.status === 'Applied' && (
                        <>
                          {application.drive?.mockInterviewEnabled && (
                            <select name="interviewType" aria-label="Interview type">
                              <option value="INTERVIEW">Interview</option>
                              <option value="MOCK_INTERVIEW">Mock interview</option>
                            </select>
                          )}
                          <input name="interview" placeholder="Required for interview: date, time or link" aria-label="Interview schedule or link; required when scheduling an interview" />
                        </>
                      )}
                      <button className="button button-small button-outline" disabled={busy}>Update</button>
                    </form>
                  ) : <span className="muted-text">{application.interviewType === 'MOCK_INTERVIEW' ? 'Mock interview' : application.interview || 'No action needed'}</span>}
                </td>
              )}
              {user.role === 'STUDENT' && (
                <td>
                  <div className="student-next-steps">
                    {application.score == null && application.status === 'Applied' && application.drive?.questions?.length > 0 && (
                      <button className="button button-small button-outline" onClick={() => onTakeTest(application)}>Take aptitude test</button>
                    )}
                    {application.drive?.codingPrompt && application.status === 'Applied' && application.codingScore == null && (
                      application.codingSubmission
                        ? <span className="muted-text">Coding submitted</span>
                        : <button className="button button-small button-outline" onClick={() => onSubmitCoding(application)}>Submit code</button>
                    )}
                    {application.interview && <span className="interview-next-step">{application.interviewType === 'MOCK_INTERVIEW' ? 'Mock interview' : 'Interview'}: {application.interview}</span>}
                    {application.status === 'Interview' && !application.interview && <span className="muted-text">Interview details not provided yet</span>}
                    {!application.interview && application.status !== 'Applied' && application.status !== 'Interview' && <span className="muted-text">No further action</span>}
                    {!application.interview && application.status === 'Applied' && !application.drive?.questions?.length && !application.drive?.codingPrompt && <span className="muted-text">Awaiting company review</span>}
                    {!application.interview && application.status === 'Applied' && (application.drive?.questions?.length ? application.score != null : true) && (!application.drive?.codingPrompt || application.codingScore != null) && (application.drive?.questions?.length || application.drive?.codingPrompt) && <span className="muted-text">Assessments complete</span>}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DepartmentSummary({ departments, detailed = false }) {
  const entries = Object.entries(departments);
  if (!entries.length) return <div className="compact-empty">Department statistics will appear as students register.</div>;
  const maxStudents = Math.max(...entries.map(([, value]) => value.total), 1);
  return (
    <div className="department-list">
      {entries.map(([name, value]) => (
        <div className="department-row" key={name}>
          <div className="department-top"><strong>{name}</strong><span>{value.selected} placed <span className="muted-text">/ {value.total} students</span></span></div>
          <div className="progress-track"><span style={{ width: `${Math.min((value.total / maxStudents) * 100, 100)}%` }} /></div>
          {detailed && <div className="department-detail">{value.total ? Math.round((value.selected / value.total) * 100) : 0}% placement rate</div>}
        </div>
      ))}
    </div>
  );
}

function AdminGrowthAnalytics({ months, applications }) {
  const totals = months.reduce((result, month) => ({
    students: result.students + month.students,
    drives: result.drives + month.drives,
    applications: result.applications + month.applications,
  }), { students: 0, drives: 0, applications: 0 });
  const selectedApplications = applications.filter((application) => application.status === 'Selected').length;
  const selectionRate = applications.length
    ? Math.round((selectedApplications / applications.length) * 100)
    : 0;
  const chartSeries = [
    { key: 'students', label: 'New students', color: '#4567da' },
    { key: 'drives', label: 'New drives', color: '#9a69d1' },
  ];

  return (
    <section className="admin-analytics" aria-labelledby="admin-analytics-title">
      <div className="admin-analytics-heading">
        <div>
          <span className="eyebrow">CAMPUS PERFORMANCE</span>
          <h2 id="admin-analytics-title">Growth &amp; placement analytics</h2>
          <p>Monthly activity trends, with a sample preview shown until real activity is recorded.</p>
        </div>
        <span className="analytics-period">Last 6 months</span>
      </div>
      <div className="analytics-summary">
        <div><span>New students</span><strong>{totals.students}</strong></div>
        <div><span>New drives</span><strong>{totals.drives}</strong></div>
        <div><span>Applications</span><strong>{totals.applications}</strong></div>
        <div><span>Overall selection rate</span><strong>{selectionRate}%</strong></div>
      </div>
      <div className="analytics-charts">
        <TrendChart title="Campus growth" subtitle="New student registrations and drives by month" months={months} series={chartSeries} />
        <TrendChart title="Application activity" subtitle="Applications submitted by month" months={months} series={[{ key: 'applications', label: 'Applications', color: '#29966b' }]} />
      </div>
    </section>
  );
}

function TrendChart({ title, subtitle, months, series }) {
  const width = 620;
  const height = 220;
  const plot = { left: 38, right: 600, top: 16, bottom: 177 };
  const isPreview = !months.length || series.every((item) => months.every((month) => !(month[item.key] > 0)));
  const sampleValues = {
    students: [2, 4, 3, 7, 6, 9],
    drives: [1, 1, 2, 2, 3, 3],
    applications: [3, 5, 4, 8, 7, 11],
  };
  const chartMonths = isPreview
    ? Array.from({ length: 6 }, (_, index) => ({
      month: `preview-${index + 1}`,
      label: `Week ${index + 1}`,
      students: sampleValues.students[index],
      drives: sampleValues.drives[index],
      applications: sampleValues.applications[index],
    }))
    : months;
  const values = chartMonths.flatMap((month) => series.map((item) => month[item.key] || 0));
  const maxValue = Math.max(...values, 1);
  const x = (index) => plot.left + (chartMonths.length > 1 ? (index / (chartMonths.length - 1)) * (plot.right - plot.left) : (plot.right - plot.left) / 2);
  const y = (value) => plot.bottom - (value / maxValue) * (plot.bottom - plot.top);

  return (
    <article className="trend-chart">
      <div className="trend-chart-heading">
        <div><h3>{title}</h3><p>{isPreview ? 'Illustrative sample trend — not live campus data' : subtitle}</p></div>
        <span className={`trend-chart-badge${isPreview ? ' trend-chart-badge-preview' : ''}`}>{isPreview ? 'Sample' : 'Live'}</span>
      </div>
      <div className="trend-legend">
        {series.map((item) => <span key={item.key}><i style={{ backgroundColor: item.color }} />{item.label}</span>)}
      </div>
      <svg className="trend-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}${isPreview ? ', illustrative sample preview and not live data' : ''}. ${series.map((item) => `${item.label}: ${chartMonths.map((month) => `${month.label || month.month} ${month[item.key] || 0}`).join(', ')}`).join('. ')}`}>
        {[0, 1, 2, 3].map((step) => {
          const value = Math.round(maxValue * (1 - step / 3));
          const lineY = plot.top + (step / 3) * (plot.bottom - plot.top);
          return (
            <g key={step}>
              <line x1={plot.left} y1={lineY} x2={plot.right} y2={lineY} className="trend-gridline" />
              <text x={plot.left - 8} y={lineY + 3} textAnchor="end" className="trend-axis-label">{value}</text>
            </g>
          );
        })}
        {series.map((item) => {
          const path = chartMonths.map((month, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(month[item.key] || 0)}`).join(' ');
          return (
            <g key={item.key}>
              <path d={path} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {chartMonths.map((month, index) => (
                <circle key={`${item.key}-${month.month}`} cx={x(index)} cy={y(month[item.key] || 0)} r="4" fill="#fff" stroke={item.color} strokeWidth="2">
                  <title>{`${month.label || month.month}: ${month[item.key] || 0} ${item.label.toLowerCase()}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
        {chartMonths.map((month, index) => (
          <text key={month.month} x={x(index)} y={height - 13} textAnchor="middle" className="trend-axis-label">{month.label || month.month}</text>
        ))}
      </svg>
    </article>
  );
}

function EmptyState({ title, text, actionLabel, onAction, compact = false }) {
  return (
    <div className={`empty-state${compact ? ' empty-state-compact' : ''}`}>
      <span className="empty-icon" aria-hidden="true">⌕</span>
      <strong>{title}</strong>
      <p>{text}</p>
      {actionLabel && onAction && <button className="button button-small button-outline empty-action" onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}

function LoadingState({ label }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <strong>{label}</strong>
      <span>Getting the latest information for you…</span>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <AnimateUIProvider tempo={0.9}>
    <App />
  </AnimateUIProvider>,
);
