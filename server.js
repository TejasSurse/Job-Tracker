const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cookieParser = require('cookie-parser');
const path = require('path');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Application = require('./models/Application');
const Watchlist = require('./models/Watchlist');
const Note = require('./models/Note');
const { protect } = require('./middleware/auth');

dotenv.config();

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// View Engine
app.set('view engine', 'ejs');

// DB Connection
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/jobtracker', {
})
    .then(() => console.log('MongoDB Connected'))
    .catch(err => console.error(err));

// --- Routes ---

// Auth Page
app.get('/login', (req, res) => {
    if (req.cookies.token) return res.redirect('/');
    res.render('login');
});

// Auth Logic
app.post('/api/auth/register', async (req, res) => {
    try {
        const { phone, password } = req.body;
        const user = await User.create({ phone, password });
        sendToken(user, 201, res);
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { phone, password } = req.body;
        if (!phone || !password) return res.status(400).json({ success: false, error: 'Please provide phone and password' });

        const user = await User.findOne({ phone });
        if (!user) return res.status(401).json({ success: false, error: 'Invalid credentials' });

        const isMatch = await user.matchPassword(password);
        if (!isMatch) return res.status(401).json({ success: false, error: 'Invalid credentials' });

        sendToken(user, 200, res);
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.get('/api/auth/logout', (req, res) => {
    res.cookie('token', 'none', {
        expires: new Date(Date.now() + 10 * 1000),
        httpOnly: true
    });
    res.status(200).json({ success: true, data: {} });
});

// Helper for Token
const sendToken = (user, statusCode, res) => {
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'secret123', {
        expiresIn: '30d'
    });

    const options = {
        expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        httpOnly: true
    };

    res.cookie('token', token, options);
    res.status(statusCode).json({ success: true, token });
};


// Dashboard Route (Protected)
app.get('/', protect, async (req, res) => {
    try {
        const applications = await Application.find({ user: req.user.id }).sort({ appliedDate: -1 });
        const watchlist = await Watchlist.find({ user: req.user.id }).sort({ createdAt: -1 });
        const notes = await Note.find({ user: req.user.id }).sort({ createdAt: -1 });

        // Stats
        const stats = {
            total: applications.length,
            replied: applications.filter(a => a.hasReplied || a.status === 'Replied').length,
            accepted: applications.filter(a => a.status === 'Offer' || a.status === 'Shortlisted').length
        };

        // Aggregation for charts
        const appsByDate = await Application.aggregate([
            { $match: { user: req.user._id } },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$appliedDate" } },
                    count: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        const appsByPlatform = await Application.aggregate([
            { $match: { user: req.user._id } },
            { $group: { _id: "$platform", count: { $sum: 1 } } }
        ]);

        res.render('dashboard', {
            user: req.user,
            stats,
            chartData: { appsByDate, appsByPlatform }
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// 2. Applications Page
app.get('/applications', protect, async (req, res) => {
    try {
        const applications = await Application.find({ user: req.user.id }).sort({ appliedDate: -1 });
        res.render('applications', { user: req.user, applications });
    } catch (err) { res.status(500).send('Server Error'); }
});

// 3. Watchlist Page
app.get('/watchlist', protect, async (req, res) => {
    try {
        const watchlist = await Watchlist.find({ user: req.user.id }).sort({ createdAt: -1 });
        res.render('watchlist', { user: req.user, watchlist });
    } catch (err) { res.status(500).send('Server Error'); }
});

// 4. Notes Page
app.get('/notes', protect, async (req, res) => {
    try {
        const notes = await Note.find({ user: req.user.id }).sort({ createdAt: -1 });
        res.render('notes', { user: req.user, notes });
    } catch (err) { res.status(500).send('Server Error'); }
});


// API Routes for CRUD
app.post('/api/applications', protect, async (req, res) => {
    try {
        req.body.user = req.user.id;
        const application = await Application.create(req.body);
        res.status(201).json({ success: true, data: application });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.put('/api/applications/:id', protect, async (req, res) => {
    try {
        let application = await Application.findById(req.params.id);
        if (!application) return res.status(404).json({ success: false, error: 'Application not found' });

        if (application.user.toString() !== req.user.id) {
            return res.status(401).json({ success: false, error: 'Not authorized' });
        }

        application = await Application.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        res.status(200).json({ success: true, data: application });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.delete('/api/applications/:id', protect, async (req, res) => {
    try {
        const application = await Application.findById(req.params.id);
        if (!application) return res.status(404).json({ success: false, error: 'Application not found' });

        if (application.user.toString() !== req.user.id) {
            return res.status(401).json({ success: false, error: 'Not authorized' });
        }

        await application.deleteOne();
        res.status(200).json({ success: true, data: {} });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

// Watchlist API
app.post('/api/watchlist', protect, async (req, res) => {
    try {
        req.body.user = req.user.id;
        const item = await Watchlist.create(req.body);
        res.status(201).json({ success: true, data: item });
    } catch (err) { res.status(400).json({ success: false, error: err.message }); }
});

app.delete('/api/watchlist/:id', protect, async (req, res) => {
    try {
        await Watchlist.deleteOne({ _id: req.params.id, user: req.user.id });
        res.json({ success: true });
    } catch (err) { res.status(400).json({ success: false }); }
});

// Notes API
app.post('/api/notes', protect, async (req, res) => {
    try {
        req.body.user = req.user.id;
        const note = await Note.create(req.body);
        res.status(201).json({ success: true, data: note });
    } catch (err) { res.status(400).json({ success: false, error: err.message }); }
});

app.delete('/api/notes/:id', protect, async (req, res) => {
    try {
        await Note.deleteOne({ _id: req.params.id, user: req.user.id });
        res.json({ success: true });
    } catch (err) { res.status(400).json({ success: false }); }
});

// Analytics API (JSON Access)
app.get('/api/analytics/data', protect, async (req, res) => {
    try {
        const appsByDate = await Application.aggregate([
            { $match: { user: req.user._id } },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$appliedDate" } },
                    count: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);
        res.json({ success: true, data: appsByDate });
    } catch (err) { res.status(500).json({ success: false }); }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
