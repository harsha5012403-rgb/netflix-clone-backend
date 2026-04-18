require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('./User');

const app = express();
const PORT = process.env.PORT || 5000;
const TMDB_API_KEY = process.env.TMDB_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || 'your_fallback_secret';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/netflix';

app.use(cors());
app.use(express.json());

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// TMDB Proxy Helper
const fetchFromTMDB = async (endpoint, params = {}) => {
  try {
    const response = await axios.get(`https://api.themoviedb.org/3${endpoint}`, {
      params: {
        api_key: TMDB_API_KEY,
        ...params
      }
    });
    return response.data;
  } catch (error) {
    console.error(`TMDB API Error (${endpoint}):`, error.message);
    throw error;
  }
};

// --- AUTH ROUTES ---

// Signup API
app.post("/api/signup", async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: "User already exists" });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      password: hashed
    });

    res.status(201).json({ message: "User created successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login API
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user) return res.status(400).json({ error: "User not found" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ error: "Invalid password" });

    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, email: user.email });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- TMDB PROXY ROUTES ---

app.get('/api/trending', async (req, res) => {
  try {
    const data = await fetchFromTMDB('/trending/all/week');
    res.json({ data: data.results });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch trending' });
  }
});

app.get('/api/movies/popular', async (req, res) => {
  try {
    const data = await fetchFromTMDB('/movie/popular');
    res.json({ data: data.results });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch popular movies' });
  }
});

app.get('/api/movies/top-rated', async (req, res) => {
  try {
    const data = await fetchFromTMDB('/movie/top_rated');
    res.json({ data: data.results });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch top rated' });
  }
});

app.get('/api/search', async (req, res) => {
  const { query } = req.query;
  if (!query) return res.status(400).json({ error: 'Query is required' });
  try {
    const data = await fetchFromTMDB('/search/multi', { query });
    res.json({ data: data.results });
  } catch (error) {
    res.status(500).json({ error: 'Failed to search' });
  }
});

app.get('/api/details/:type/:id', async (req, res) => {
  const { type, id } = req.params;
  try {
    const data = await fetchFromTMDB(`/${type}/${id}`, { append_to_response: 'videos,credits,similar,recommendations' });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch details' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
