const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    companyName: {
        type: String,
        required: true,
        trim: true
    },
    position: {
        type: String,
        trim: true,
        default: 'Not Specified'
    },
    jobUrl: {
        type: String,
        trim: true
    },
    platform: {
        type: String, // LinkedIn, Indeed, etc.
        required: true
    },
    description: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['Applied', 'In Progress', 'Interview', 'Shortlisted', 'Offer', 'Rejected', 'Replied'],
        default: 'Applied'
    },
    hasReplied: {
        type: Boolean,
        default: false
    },
    appliedDate: {
        type: Date,
        default: Date.now
    },
    followUpDate: {
        type: Date
    },
    resumeLink: {
        type: String,
        trim: true
    }
});

module.exports = mongoose.model('Application', applicationSchema);
