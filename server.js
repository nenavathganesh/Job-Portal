require('dotenv').config();


const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'nenavathganesh4322@gmail.com',
    pass: process.env.EMAIL_PASS,

  }
});

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });


const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync('uploads')) {
      fs.mkdirSync('uploads');
    }
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, Date.now() + ext);
  }
});
const upload = multer({ storage });

// Get all jobs
app.get('/jobs', (req, res) => {
  const filePath = path.join(__dirname, 'jobs.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.json([]);
    try {
      res.json(JSON.parse(data));
    } catch (e) {
      res.json([]);
    }
  });
});

// Post a new job
app.post('/jobs', (req, res) => {
  try {
    const filePath = path.join(__dirname, 'jobs.json');
    let jobs = [];
    if (fs.existsSync(filePath)) {
      const fileData = fs.readFileSync(filePath, 'utf8');
      jobs = JSON.parse(fileData || '[]');
    }

    const newJob = {
      id: Date.now(),
      ...req.body,
      createdAt: new Date()
    };

    jobs.push(newJob);
    fs.writeFileSync(filePath, JSON.stringify(jobs, null, 2));

    res.status(201).json(newJob);
  } catch (err) {
    console.error('Server error posting job:', err);
    res.status(500).json({ error: 'Server error posting job' });
  }
});

// DELETE a job by ID
app.delete('/jobs/:id', (req, res) => {
  const jobId = String(req.params.id);
  const filePath = path.join(__dirname, 'jobs.json');

  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) {
      return res.status(500).json({ error: 'Could not read jobs file' });
    }

    try {
      const jobs = JSON.parse(data);
      const filteredJobs = jobs.filter(job => String(job.id) !== jobId);

      fs.writeFileSync(filePath, JSON.stringify(filteredJobs, null, 2));
      res.json({ message: 'Job deleted successfully' });
    } catch (parseError) {
      console.error('Error deleting job:', parseError);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
});

// Get all applications
app.get('/applications', (req, res) => {
  const filePath = path.join(__dirname, 'applications.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.json([]);
    try {
      res.json(JSON.parse(data));
    } catch {
      res.json([]);
    }
  });
});

// Get applications for a specific candidate email
app.get('/applications/seeker/:email', (req, res) => {
  const filePath = path.join(__dirname, 'applications.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Could not read applications' });
    try {
      const applications = JSON.parse(data);
      const userApplications = applications.filter(app => app.email === req.params.email || app.applicantEmail === req.params.email);
      res.json(userApplications);
    } catch (e) {
      res.json([]);
    }
  });
});

// Update candidate application status (with email notification)
app.patch('/applications/:id/status', async (req, res) => {
  const filePath = path.join(__dirname, 'applications.json');
  
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Could not read applications' });
    
    let applications = [];
    try {
      applications = JSON.parse(data);
    } catch (e) {
      applications = [];
    }

    const index = applications.findIndex(app => String(app.id) === String(req.params.id));
    if (index === -1) {
      return res.status(404).json({ error: 'Application not found' });
    }

    applications[index].status = req.body.status;

    fs.writeFile(filePath, JSON.stringify(applications, null, 2), (writeErr) => {
      if (writeErr) {
        return res.status(500).json({ error: 'Could not save application' });
      }

      const candidateEmail = applications[index].applicantEmail || applications[index].email;
      if (candidateEmail) {
        const mailOptions = {
          from: 'nenavathganesh4322@gmail.com',
          to: candidateEmail,
          subject: 'Job Application Status Update',
          text: `Hello, your job application status has been updated to: ${req.body.status}`
        };

        transporter.sendMail(mailOptions, (mailErr, info) => {
          if (mailErr) console.error('Error sending email:', mailErr);
        });
      }

      res.status(200).json({ message: 'Status updated successfully', application: applications[index] });
    });
  });
});

// Delete an application by ID
app.delete('/applications/:id', (req, res) => {
  const appId = String(req.params.id);
  const filePath = path.join(__dirname, 'applications.json');
  
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Could not read applications file' });

    try {
      let applications = JSON.parse(data);
      const appToDelete = applications.find((app) => String(app.id) === appId);
      
      if (!appToDelete) return res.status(404).json({ error: 'Application not found' });
      
      if (appToDelete.resumeUrl) {
        const resumeFilePath = path.join(__dirname, appToDelete.resumeUrl);
        if (fs.existsSync(resumeFilePath)) fs.unlinkSync(resumeFilePath);
      }
      
      const filteredApplications = applications.filter((app) => String(app.id) !== appId);
      fs.writeFileSync(filePath, JSON.stringify(filteredApplications, null, 2));
      
      res.json({ message: 'Application and associated resume deleted successfully' });
    } catch (parseError) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });
});

// Post a new application with Native Gemini AI PDF Resume Scanning
app.post('/apply', upload.single('resume'), async (req, res) => {
  try {
    const { jobId, ...otherBodyData } = req.body;

    const jobsFilePath = path.join(__dirname, 'jobs.json');
    let jobDetails = "General Software Development Role";
    if (fs.existsSync(jobsFilePath)) {
      const jobs = JSON.parse(fs.readFileSync(jobsFilePath, 'utf8') || '[]');
      const matchedJob = jobs.find(j => String(j.id) === String(jobId));
      if (matchedJob) {
        jobDetails = `Title: ${matchedJob.title}\nDescription: ${matchedJob.description}\nRequirements: ${matchedJob.requirements || 'N/A'}`;
      }
    }

    let matchScore = 75;
    let matchSummary = "Resume scanned and evaluated successfully.";

    try {
      const promptText = `You are an expert ATS (Applicant Tracking System). Analyze the candidate's attached resume PDF against the job description below. 
      Provide a match percentage (0-100) and a brief 1-2 sentence summary explaining why based on skills and experience.
      
      JOB DESCRIPTION:
      ${jobDetails}

      Respond ONLY in valid JSON format with no extra markdown blocks, using this exact structure:
      {
        "matchPercentage": number,
        "summary": "string"
      }`;

      let parts = [{ text: promptText }];

      if (req.file && fs.existsSync(req.file.path)) {
        const fileBuffer = fs.readFileSync(req.file.path);
        parts.push({
          inlineData: {
            data: fileBuffer.toString("base64"),
            mimeType: req.file.mimetype || "application/pdf"
          }
        });
      }

      console.log("Sending resume PDF to Gemini 2.0 Flash...");
      const response = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: [{ role: 'user', parts: parts }],
      });

      let textResponse = response.text.trim();
      if (textResponse.startsWith('```json')) {
        textResponse = textResponse.replace(/^```json/, '').replace(/```$/, '').trim();
      }
      
      const aiResult = JSON.parse(textResponse);
      matchScore = Number(aiResult.matchPercentage) || 75;
      matchSummary = aiResult.summary || "Successfully matched against job requirements.";
      console.log(`Successfully Scanned! Score: ${matchScore}% | Summary: ${matchSummary}`);

   } catch (aiErr) {
      console.error('❌ Gemini AI scan rate limited or failed. Applying fallback score.');
      matchScore = 75;
      matchSummary = "Resume uploaded and saved successfully (AI rate limit reached, default score applied).";
    }

    const filePath = path.join(__dirname, 'applications.json');
    let applications = [];
    if (fs.existsSync(filePath)) {
      applications = JSON.parse(fs.readFileSync(filePath, 'utf8') || '[]');
    }

    const fileUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const newApplication = {
      id: Date.now(),
      jobId,
      ...otherBodyData,
      resume: fileUrl,
      resumeUrl: fileUrl,
      matchScore: matchScore,
      matchSummary: matchSummary,
      appliedAt: new Date()
    };

    applications.push(newApplication);
    fs.writeFileSync(filePath, JSON.stringify(applications, null, 2));

    res.status(201).json(newApplication);
  } catch (err) {
    console.error('Server error processing application:', err);
    res.status(500).json({ error: 'Server error processing application' });
  }
});
// ... existing app.post('/apply', ...) route ...

// ==========================================
// 📌 PASTE THE AUTHENTICATION ROUTES HERE
// ==========================================
app.post('/api/signup', (req, res) => {
  const { email, password, name } = req.body;
  const usersFile = path.join(__dirname, 'users.json');
  let users = [];

  if (fs.existsSync(usersFile)) {
    users = JSON.parse(fs.readFileSync(usersFile, 'utf8') || '[]');
  }

  const existingUser = users.find(u => u.email === email);
  if (existingUser) {
    return res.status(400).json({ error: 'User with this email already exists. Please login.' });
  }

  const newUser = { id: Date.now(), name, email, password };
  users.push(newUser);
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));

  res.status(201).json({ 
    message: 'Account created successfully', 
    user: { id: newUser.id, name, email } 
  });
});

// 1. UPDATE SIGNUP ROUTE (Around line 302)
app.post('/api/signup', (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Please provide name, email, and password.' });
  }

  const usersFile = path.join(__dirname, 'users.json');
  let users = [];

  if (fs.existsSync(usersFile)) {
    try {
      users = JSON.parse(fs.readFileSync(usersFile, 'utf8') || '[]');
    } catch (e) {
      users = [];
    }
  }

  // Check if user already exists
  const existingUser = users.find(u => u.email === email);
  if (existingUser) {
    return res.status(400).json({ error: 'User with this email already exists.' });
  }

  // Default to 'job_seeker' if role is invalid or missing
  const userRole = role === 'recruiter' ? 'recruiter' : 'job_seeker';

  const newUser = {
    id: Date.now().toString(),
    name,
    email,
    password, // Note: Remember to hash passwords in production with bcrypt!
    role: userRole
  };

  users.push(newUser);
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));

  res.status(201).json({
    message: 'User created successfully',
    user: { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role }
  });
});

// 2. UPDATE LOGIN ROUTE (Around line 326)
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const usersFile = path.join(__dirname, 'users.json');
  let users = [];

  if (fs.existsSync(usersFile)) {
    try {
      users = JSON.parse(fs.readFileSync(usersFile, 'utf8') || '[]');
    } catch (e) {
      users = [];
    }
  }

  const user = users.find(u => u.email === email && u.password === password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  res.json({
    message: 'Login successful',
    user: { 
      id: user.id, 
      name: user.name, 
      email: user.email, 
      role: user.role || 'job_seeker' // Fallback to job_seeker for older accounts
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
// FORGOT PASSWORD ROUTE
app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  const usersFile = path.join(__dirname, 'users.json');
  let users = [];

  if (fs.existsSync(usersFile)) {
    try {
      users = JSON.parse(fs.readFileSync(usersFile, 'utf8') || '[]');
    } catch (e) {
      users = [];
    }
  }

  const user = users.find(u => u.email === email);
  if (!user) {
    return res.status(404).json({ error: 'No account found with this email address.' });
  }

  // Generate a random temporary password
  const tempPassword = Math.random().toString(36).slice(-8);
  user.password = tempPassword;
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));

  // Send the temporary password using your existing Nodemailer transporter
  try {
    await transporter.sendMail({
      from: '"Job Portal" <nenavathganesh4322@gmail.com>', // Replace with your email if needed
      to: email,
      subject: 'Password Reset Request',
      text: `Hello ${user.name},\n\nYour new temporary password is: ${tempPassword}\n\nPlease use this password to log in, and make sure to remember it!`
    });

    res.json({ message: 'A new temporary password has been sent to your email!' });
  } catch (err) {
    console.error('Nodemailer error:', err);
    res.status(500).json({ error: 'Failed to send reset email.' });
  }
});
// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});