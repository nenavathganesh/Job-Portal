import React, { useEffect, useState, FormEvent } from 'react';
import api from './api';

interface Job {
  id: string;
  title: string;
  company: string;
  salary?: string;
  description?: string;
}

interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  applicantName: string;
  applicantEmail: string;
  coverLetter?: string;
  resumeUrl?: string;
  status?: string;
  aiMatchScore?: string;
  aiReason?: string;
  appliedAt: string;
}

export default function App() {
  // --- AUTHENTICATION STATES ---
  const [user, setUser] = useState<{ id: number; name: string; email: string; role: 'recruiter' | 'job_seeker' } | null>(null);
  const [authView, setAuthView] = useState<'login' | 'signup' | 'forgot'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authRole, setAuthRole] = useState<'recruiter' | 'job_seeker'>('job_seeker');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  // Force Password Change States
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [newCustomPassword, setNewCustomPassword] = useState('');

  // --- DASHBOARD STATES ---
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [recruiterTab, setRecruiterTab] = useState<'jobs' | 'applicants'>('jobs');

  // Recruiter States
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [salary, setSalary] = useState('');
  const [description, setDescription] = useState('');

  // Job Seeker States
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const fetchJobs = () => {
    api.get('/jobs').then((res) => setJobs(res.data)).catch((err) => console.error(err));
  };

  const fetchApplications = () => {
    api.get('/applications').then((res) => setApplications(res.data)).catch((err) => console.error(err));
  };

  useEffect(() => {
    if (user) {
      fetchJobs();
      fetchApplications();
    }
  }, [user]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');

    if (authView === 'forgot') {
      try {
        const response = await api.post('/api/forgot-password', { email: authEmail });
        setAuthSuccess(response.data.message);
      } catch (err: any) {
        setAuthError(err.response?.data?.error || 'Failed to reset password');
      }
      return;
    }

    const endpoint = authView === 'signup' ? '/api/signup' : '/api/login';
    try {
      const response = await api.post(endpoint, {
        email: authEmail,
        password: authPassword,
        name: authName,
        role: authRole
      });

      if (response.data.mustChangePassword) {
        setMustChangePassword(true);
      } else {
        setUser(response.data.user);
        if (response.data.user.name) setApplicantName(response.data.user.name);
        if (response.data.user.email) setApplicantEmail(response.data.user.email);
      }
    } catch (err: any) {
      setAuthError(err.response?.data?.error || 'Authentication failed');
    }
  };

 const handleForceChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    console.log("Submitting password change for:", authEmail); // Check this in F12 console

    try {
      const response = await api.post('/api/force-change-password', {
        email: authEmail,
        newPassword: newCustomPassword
      });
      setMustChangePassword(false);
      setUser(response.data.user);
      if (response.data.user.name) setApplicantName(response.data.user.name);
      if (response.data.user.email) setApplicantEmail(response.data.user.email);
    } catch (err: any) {
      console.error("Password change error:", err.response?.data);
      setAuthError(err.response?.data?.error || 'Failed to update password');
    }
  };

  const handleJobSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title || !company) return alert('Please enter job title and company');

    if (editingId) {
      api.put(`/jobs/${editingId}`, { title, company, salary, description })
        .then(() => {
          setEditingId(null);
          setTitle(''); setCompany(''); setSalary(''); setDescription('');
          fetchJobs();
        })
        .catch(() => alert('Failed to update job'));
    } else {
      api.post('/jobs', { title, company, salary, description })
        .then(() => {
          setTitle(''); setCompany(''); setSalary(''); setDescription('');
          fetchJobs();
        })
        .catch(() => alert('Failed to post job'));
    }
  };

  const handleDeleteJob = (id: string) => {
    api.delete(`/jobs/${id}`).then(() => fetchJobs());
  };

  const handleStatusChange = (appId: string, newStatus: string) => {
    api.patch(`/applications/${appId}/status`, { status: newStatus }).then(() => fetchApplications());
  };

  const handleApply = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedJob) return;

    const formData = new FormData();
    formData.append('jobId', selectedJob.id);
    formData.append('jobTitle', selectedJob.title);
    formData.append('applicantName', applicantName);
    formData.append('applicantEmail', applicantEmail);
    formData.append('coverLetter', coverLetter);
    if (resumeFile) formData.append('resume', resumeFile);

    api.post('/apply', formData)
      .then(() => {
        alert('Application submitted successfully! 🎉');
        setSelectedJob(null);
        setCoverLetter('');
        setResumeFile(null);
        fetchApplications();
      })
      .catch(() => alert('Submission failed'));
  };

  const filteredJobs = jobs.filter((job) => 
    job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    job.company.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Accepted': return '#059669';
      case 'Rejected': return '#dc2626';
      case 'Reviewing': return '#d97706';
      default: return '#2563eb';
    }
  };

  // --- FORCE PASSWORD CHANGE SCREEN ---
  if (!user && mustChangePassword) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b0f19', color: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ background: '#111827', padding: '40px', borderRadius: '16px', width: '380px', border: '1px solid #1f2937', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '8px', fontSize: '24px', background: 'linear-gradient(90deg, #38bdf8, #818cf8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Set New Password
          </h2>
          <p style={{ textAlign: 'center', color: '#64748b', fontSize: '13px', marginBottom: '24px' }}>
            You logged in with a temporary password. Please create a permanent new password.
          </p>

          {authError && <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '10px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', textAlign: 'center' }}>{authError}</div>}

          <form onSubmit={handleForceChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <input 
              type="password" placeholder="New Password (min 6 chars)" value={newCustomPassword} onChange={(e) => setNewCustomPassword(e.target.value)} required
              style={{ padding: '12px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', outline: 'none' }}
            />
            <button type="submit" style={{ padding: '12px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontWeight: 'bold', cursor: 'pointer', marginTop: '6px' }}>
              Save New Password & Login
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- STANDARD AUTH SCREEN ---
  if (!user) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b0f19', color: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ background: '#111827', padding: '40px', borderRadius: '16px', width: '380px', border: '1px solid #1f2937', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '8px', fontSize: '24px', background: 'linear-gradient(90deg, #38bdf8, #818cf8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            {authView === 'signup' ? 'Create Account' : authView === 'forgot' ? 'Reset Password' : 'Welcome Back'}
          </h2>
          <p style={{ textAlign: 'center', color: '#64748b', fontSize: '13px', marginBottom: '24px' }}>
            {authView === 'signup' ? 'Select your role to get started' : authView === 'forgot' ? 'We will email you a temporary password' : 'Login to your portal'}
          </p>

          {authError && <div style={{ background: '#7f1d1d', color: '#fca5a5', padding: '10px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', textAlign: 'center' }}>{authError}</div>}
          {authSuccess && <div style={{ background: '#064e3b', color: '#a7f3d0', padding: '10px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', textAlign: 'center' }}>{authSuccess}</div>}

          <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {authView === 'signup' && (
              <>
                <input 
                  type="text" placeholder="Full Name" value={authName} onChange={(e) => setAuthName(e.target.value)} required
                  style={{ padding: '12px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', outline: 'none' }}
                />
                <div style={{ display: 'flex', gap: '15px', padding: '4px 0', justifyContent: 'center' }}>
                  <label style={{ color: '#cbd5e1', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input type="radio" name="role" checked={authRole === 'job_seeker'} onChange={() => setAuthRole('job_seeker')} />
                    Job Seeker
                  </label>
                  <label style={{ color: '#cbd5e1', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input type="radio" name="role" checked={authRole === 'recruiter'} onChange={() => setAuthRole('recruiter')} />
                    Recruiter
                  </label>
                </div>
              </>
            )}

            <input 
              type="email" placeholder="Email Address" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} required
              style={{ padding: '12px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', outline: 'none' }}
            />

            {authView !== 'forgot' && (
              <input 
                type="password" placeholder="Password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} required
                style={{ padding: '12px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', outline: 'none' }}
              />
            )}

            {authView === 'login' && (
              <div style={{ textAlign: 'right', marginTop: '-6px' }}>
                <span onClick={() => { setAuthView('forgot'); setAuthError(''); setAuthSuccess(''); }} style={{ color: '#38bdf8', fontSize: '12px', cursor: 'pointer' }}>
                  Forgot password?
                </span>
              </div>
            )}

            <button type="submit" style={{ padding: '12px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#fff', fontWeight: 'bold', cursor: 'pointer', marginTop: '6px' }}>
              {authView === 'signup' ? 'Sign Up' : authView === 'forgot' ? 'Send Temporary Password' : 'Login'}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '14px', color: '#94a3b8' }}>
            {authView === 'forgot' ? (
              <span onClick={() => { setAuthView('login'); setAuthError(''); setAuthSuccess(''); }} style={{ color: '#38bdf8', cursor: 'pointer', fontWeight: '600' }}>
                Back to Login
              </span>
            ) : authView === 'signup' ? (
              <span>Already have an account? <b onClick={() => { setAuthView('login'); setAuthError(''); setAuthSuccess(''); }} style={{ color: '#38bdf8', cursor: 'pointer' }}>Login here</b></span>
            ) : (
              <span>Don't have an account? <b onClick={() => { setAuthView('signup'); setAuthError(''); setAuthSuccess(''); }} style={{ color: '#38bdf8', cursor: 'pointer' }}>Sign up here</b></span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- RECRUITER DASHBOARD ---
  if (user.role === 'recruiter') {
    return (
      <div style={{ padding: '40px 20px', color: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif', maxWidth: '850px', margin: '0 auto', background: '#0b0f19', minHeight: '100vh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111827', padding: '12px 20px', borderRadius: '12px', marginBottom: '20px', border: '1px solid #1f2937' }}>
          <span style={{ fontSize: '14px', color: '#94a3b8' }}>Recruiter Portal • <b style={{ color: '#38bdf8' }}>{user.name}</b></span>
          <button onClick={() => setUser(null)} style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>Logout</button>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginBottom: '25px' }}>
          <button onClick={() => setRecruiterTab('jobs')} style={{ background: recruiterTab === 'jobs' ? '#2563eb' : '#111827', color: '#fff', border: '1px solid #1f2937', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}>Manage Jobs ({jobs.length})</button>
          <button onClick={() => setRecruiterTab('applicants')} style={{ background: recruiterTab === 'applicants' ? '#2563eb' : '#111827', color: '#fff', border: '1px solid #1f2937', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}>View Applicants ({applications.length})</button>
        </div>

        {recruiterTab === 'jobs' ? (
          <div>
            <form onSubmit={handleJobSubmit} style={{ background: '#111827', padding: '24px', borderRadius: '12px', marginBottom: '24px', border: '1px solid #1f2937' }}>
              <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', color: '#38bdf8' }}>{editingId ? 'Edit Job Posting' : 'Post a New Job'}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <input type="text" placeholder="Job Title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: '10px', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }} />
                <input type="text" placeholder="Company Name" value={company} onChange={(e) => setCompany(e.target.value)} style={{ padding: '10px', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }} />
              </div>
              <input type="text" placeholder="Salary (e.g. $90,000 / Year)" value={salary} onChange={(e) => setSalary(e.target.value)} style={{ width: '100%', padding: '10px', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#fff', marginBottom: '12px', boxSizing: 'border-box' }} />
              <textarea placeholder="Job Description..." value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ width: '100%', padding: '10px', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#fff', marginBottom: '16px', boxSizing: 'border-box' }} />
              <button type="submit" style={{ width: '100%', padding: '12px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}>{editingId ? 'Update Job' : 'Publish Job'}</button>
            </form>

            <div style={{ display: 'grid', gap: '14px' }}>
              {jobs.map(job => (
                <div key={job.id} style={{ background: '#111827', padding: '18px', borderRadius: '10px', border: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 style={{ margin: '0 0 4px 0', color: '#f8fafc' }}>{job.title}</h4>
                    <p style={{ margin: 0, color: '#38bdf8', fontSize: '13px' }}>{job.company} {job.salary && `• ${job.salary}`}</p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button onClick={() => { setEditingId(job.id); setTitle(job.title); setCompany(job.company); setSalary(job.salary || ''); setDescription(job.description || ''); }} style={{ background: '#d97706', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>Edit</button>
                    <button onClick={() => handleDeleteJob(job.id)} style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {applications.map(app => (
              <div key={app.id} style={{ background: '#111827', padding: '20px', borderRadius: '12px', border: '1px solid #1f2937', display: 'grid', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', color: '#38bdf8' }}>{app.applicantName}</h3>
                    <p style={{ margin: 0, color: '#94a3b8', fontSize: '13px' }}>Applied for: <b style={{ color: '#fff' }}>{app.jobTitle}</b> ({app.applicantEmail})</p>
                  </div>
                  <select value={app.status || 'Pending'} onChange={(e) => handleStatusChange(app.id, e.target.value)} style={{ background: getStatusColor(app.status || 'Pending'), color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>
                    <option value="Pending">Pending</option>
                    <option value="Reviewing">Reviewing</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
                {app.aiMatchScore && (
                  <div style={{ background: '#064e3b', padding: '10px', borderRadius: '8px', fontSize: '13px', color: '#d1fae5' }}>
                    <b>🤖 Gemini ATS Match: {app.aiMatchScore}</b> — {app.aiReason}
                  </div>
                )}
                {app.resumeUrl && <a href={`http://localhost:5000${app.resumeUrl}`} target="_blank" rel="noreferrer" style={{ color: '#60a5fa', fontSize: '13px', textDecoration: 'none' }}>View Resume PDF</a>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- JOB SEEKER DASHBOARD ---
  const myApplications = applications.filter(app => app.applicantEmail.toLowerCase() === user.email.toLowerCase());

  return (
    <div style={{ padding: '40px 20px', color: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif', maxWidth: '850px', margin: '0 auto', background: '#0b0f19', minHeight: '100vh' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111827', padding: '12px 20px', borderRadius: '12px', marginBottom: '25px', border: '1px solid #1f2937' }}>
        <span style={{ fontSize: '14px', color: '#94a3b8' }}>Candidate Portal • <b style={{ color: '#38bdf8' }}>{user.name}</b></span>
        <button onClick={() => setUser(null)} style={{ background: '#dc2626', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>Logout</button>
      </div>

      <h2 style={{ fontSize: '22px', marginBottom: '15px' }}>Find & Apply for Jobs</h2>
      <input type="text" placeholder="🔍 Search open positions..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ width: '100%', padding: '14px', borderRadius: '10px', border: '1px solid #334155', background: '#111827', color: '#fff', marginBottom: '25px', boxSizing: 'border-box', outline: 'none' }} />

      <div style={{ display: 'grid', gap: '16px', marginBottom: '40px' }}>
        {filteredJobs.map(job => (
          <div key={job.id} style={{ background: '#111827', padding: '20px', borderRadius: '12px', border: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: '0 0 6px 0', color: '#f8fafc' }}>{job.title}</h3>
              <p style={{ color: '#38bdf8', margin: '0 0 8px 0', fontSize: '14px' }}>{job.company} {job.salary && `• ${job.salary}`}</p>
              <p style={{ color: '#94a3b8', fontSize: '13px', margin: 0 }}>{job.description}</p>
            </div>
            <button onClick={() => setSelectedJob(job)} style={{ background: '#059669', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', whiteSpace: 'nowrap' }}>Apply Now</button>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: '22px', marginBottom: '15px' }}>My Applications ({myApplications.length})</h2>
      <div style={{ display: 'grid', gap: '14px' }}>
        {myApplications.length === 0 ? (
          <p style={{ color: '#64748b' }}>You haven't applied to any jobs yet.</p>
        ) : (
          myApplications.map(app => (
            <div key={app.id} style={{ background: '#111827', padding: '18px', borderRadius: '12px', border: '1px solid #1f2937', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: '0 0 4px 0', color: '#f8fafc' }}>{app.jobTitle}</h4>
                <span style={{ background: getStatusColor(app.status || 'Pending'), color: '#fff', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold' }}>{app.status || 'Pending'}</span>
              </div>
              {app.aiMatchScore && <span style={{ color: '#34d399', fontSize: '13px' }}><b>Match:</b> {app.aiMatchScore}</span>}
            </div>
          ))
        )}
      </div>

      {selectedJob && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.75)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <form onSubmit={handleApply} style={{ background: '#0f172a', padding: '30px', borderRadius: '14px', width: '400px', display: 'grid', gap: '12px', border: '1px solid #334155' }}>
            <h3 style={{ margin: 0, color: '#f8fafc' }}>Apply for {selectedJob.title}</h3>
            <p style={{ color: '#38bdf8', fontSize: '13px', margin: 0 }}>{selectedJob.company}</p>
            <textarea placeholder="Cover letter / message..." value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} style={{ padding: '10px', background: '#1e293b', border: '1px solid #475569', borderRadius: '8px', color: '#fff', height: '80px' }} />
            <div style={{ display: 'grid', gap: '4px' }}>
              <label style={{ fontSize: '12px', color: '#94a3b8' }}>Upload Resume (PDF):</label>
              <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setResumeFile(e.target.files ? e.target.files[0] : null)} style={{ color: '#cbd5e1', fontSize: '13px' }} />
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
              <button type="submit" style={{ background: '#059669', color: '#fff', border: 'none', padding: '10px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', flex: 1 }}>Submit</button>
              <button type="button" onClick={() => setSelectedJob(null)} style={{ background: '#334155', color: '#fff', border: 'none', padding: '10px', borderRadius: '8px', cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}