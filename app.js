import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/9.22.2/firebase-auth.js";
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    arrayUnion,
    arrayRemove,
    runTransaction,
    serverTimestamp,
    collection,
    query,
    where,
    getDocs
} from "https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDcpyOc6VPmY5JJQ2pYUjdlhO6_sbkZjq8",
    authDomain: "movie-booking-system-batch-08.firebaseapp.com",
    projectId: "movie-booking-system-batch-08",
    storageBucket: "movie-booking-system-batch-08.firebasestorage.app",
    messagingSenderId: "112510162108",
    appId: "1:112510162108:web:d8e5de9a0ce38eb3706cb9",
    measurementId: "G-LE1CHJ2Q8D"
};


const TMDB_API_KEY = "720ff1c4f4bd78eae588032a52eb2fdd";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let appState = {
    currentMovie: null, 
    currentShowId: null, 
    currentShowData: null, 
    selectedSeats: [], 
    pricePerSeat: 12.50, 
    selectedDate: null, 
    selectedTime: null, 
    isRescheduling: false, 
    originalBookingId: null, 
    originalSeats: [], 
    maxSeats: null,
};

const SHOWTIMES = ['10:00', '12:30', '15:00', '18:00', '21:00'];

const pages = document.querySelectorAll('[data-page]');
const loaderModal = document.getElementById('loader-modal');

const navHome = document.getElementById('nav-home');
const navMyTickets = document.getElementById('nav-my-tickets');
const navLogin = document.getElementById('nav-login');
const navLogout = document.getElementById('nav-logout');
const authNavButtons = document.querySelectorAll('.nav-btn-auth');
const noAuthNavButtons = document.querySelectorAll('.nav-btn-no-auth');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');

const movieGrid = document.getElementById('movie-grid');
const movieDetailContent = document.getElementById('movie-detail-content');
const backToHomeBtn = document.getElementById('back-to-home-btn');

const dateSelector = document.getElementById('date-selector');
const showtimeButtons = document.getElementById('showtime-buttons');
const seatMapContainer = document.getElementById('seat-map-container');
const summaryMovieTitle = document.getElementById('summary-movie-title');
const summaryDate = document.getElementById('summary-date');
const summaryTime = document.getElementById('summary-time');
const summarySeatCount = document.getElementById('summary-seat-count');
const summaryTotalPrice = document.getElementById('summary-total-price');
const proceedToPaymentBtn = document.getElementById('proceed-to-payment-btn');

const paymentForm = document.getElementById('payment-form');
const backToSeatsBtn = document.getElementById('back-to-seats-btn');
const myBookingsList = document.getElementById('my-bookings-list');

const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const showSignupLink = document.getElementById('show-signup-link');
const showLoginLink = document.getElementById('show-login-link');

const trailerModal = document.getElementById('trailer-modal');
const closeTrailerModalBtn = document.getElementById('close-trailer-modal');
const trailerPlayerContainer = document.getElementById('trailer-player-container');

/**
 * Toggles the visibility of the global loader.
 * @param {boolean} show - True to show, false to hide.
 */
function showLoader(show) {
    loaderModal.style.display = show ? 'flex' : 'none';
}

/**
 * SPA Navigation: Shows the requested page and hides all others.
 * @param {string} pageId - The ID of the <section> element to show.
 */
function showPage(pageId) {
    pages.forEach(page => {
        page.classList.toggle('active-page', page.id === pageId);
    });
    window.scrollTo(0, 0);
}

/**
 * Updates the auth-related UI elements based on login state.
 * @param {boolean} isLoggedIn - True if user is logged in.
 */
function updateAuthUI(isLoggedIn) {
    authNavButtons.forEach(btn => btn.style.display = isLoggedIn ? 'inline-block' : 'none');
    noAuthNavButtons.forEach(btn => btn.style.display = isLoggedIn ? 'none' : 'inline-block');
}


/**
 * Generates next 5 days from today
 * @returns {Array<{dateStr: string, dayName: string, fullDate: string}>}
 */
function getNext5Days() {
    const days = [];
    const today = new Date();

    for (let i = 0; i < 5; i++) {
        const date = new Date(today);
        date.setDate(today.getDate() + i);

        const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD
        const dayName = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : date.toLocaleDateString('en-US', { weekday: 'short' });
        const fullDate = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

        days.push({ dateStr, dayName, fullDate });
    }

    return days;
}

/**
 * Gets available showtimes for a given date
 * @param {string} dateStr - Date in YYYY-MM-DD format
 * @returns {Array<string>} - Array of available showtimes
 */
function getAvailableShowtimes(dateStr) {
    const now = new Date();
    const selectedDate = new Date(dateStr);

    if (selectedDate.toDateString() === now.toDateString()) {
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        return SHOWTIMES.filter(time => {
            const [hour, minute] = time.split(':').map(Number);
            return hour > currentHour || (hour === currentHour && minute > currentMinute);
        });
    }

    return SHOWTIMES;
}

/**
 * Fetches a list of movies from TMDB based on a search term.
 * @param {string} title 
 * @returns {Promise<Array>} - A promise that resolves to an array of movie objects.
 */
async function fetchMoviesBySearch(title) {
    try {
        const url = `${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}&language=en-US&page=1`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.results && data.results.length > 0) {
            return data.results;
        } else {
            console.warn("No movies found");
            return [];
        }
    } catch (error) {
        console.error("Error fetching movie search:", error);
        return [];
    }
}

/**
 * Fetches detailed information for a single movie by its TMDB ID.
 * @param {number} movieId - The TMDB movie ID.
 * @returns {Promise<Object>} - A promise that resolves to the detailed movie object.
 */
async function fetchMovieById(movieId) {
    try {
        // Fetch movie details with append_to_response for credits and videos
        const url = `${TMDB_BASE_URL}/movie/${movieId}?api_key=${TMDB_API_KEY}&language=en-US&append_to_response=credits,videos`;
        const res = await fetch(url);
        const data = await res.json();

        if (data.id) {
            return data;
        } else {
            throw new Error(data.status_message || "Movie not found");
        }
    } catch (error) {
        console.error("Error fetching movie details:", error);
        throw error;
    }
}


/**
 * Gets the full poster URL from TMDB path
 * @param {string} posterPath - TMDB poster path
 * @param {string} size - Size (w200, w300, w500, original)
 * @returns {string} - Full poster URL
 */
function getTMDBPosterUrl(posterPath, size = 'w500') {
    if (!posterPath) {
        return 'https://via.placeholder.com/300x450.png?text=No+Poster';
    }
    return `${TMDB_IMAGE_BASE}/${size}${posterPath}`;
}

/**
 * Gets the full backdrop URL from TMDB path
 * @param {string} backdropPath - TMDB backdrop path
 * @returns {string} - Full backdrop URL
 */
function getTMDBBackdropUrl(backdropPath) {
    if (!backdropPath) {
        return 'https://via.placeholder.com/1280x720.png?text=No+Image';
    }
    return `${TMDB_IMAGE_BASE}/original${backdropPath}`;
}

/**
 * Creates and appends movie cards to the movie grid.
 * @param {Array<Object>} movies - An array of movie objects from TMDB search/list.
 */
function renderMovieGrid(movies) {
    movieGrid.innerHTML = ''; // Clear existing
    if (!movies || movies.length === 0) {
        movieGrid.innerHTML = '<p>No movies found.</p>';
        return;
    }

    movies.forEach(movie => {
        // TMDB structure: poster_path, title, release_date, id
        const posterUrl = getTMDBPosterUrl(movie.poster_path, 'w300');
        const card = document.createElement('div');
        card.className = 'movie-card';
        card.dataset.movieId = movie.id; // Store TMDB ID for click

        const img = document.createElement('img');
        img.src = posterUrl;
        img.alt = `${movie.title} Poster`;
        img.loading = 'lazy';
        img.onerror = function () {
            this.src = 'https://via.placeholder.com/200x300.png?text=No+Image';
        };

        const infoDiv = document.createElement('div');
        infoDiv.className = 'movie-card-info';
        const year = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';
        infoDiv.innerHTML = `
            <h3>${movie.title}</h3>
            <p>${year}</p>
        `;

        card.appendChild(img);
        card.appendChild(infoDiv);
        movieGrid.appendChild(card);
    });
}

/**
 * Renders the detailed movie view with TMDB data and hero layout.
 * @param {Object} movie - The full movie detail object from TMDB.
 */
async function renderMovieDetail(movie) {
    // TMDB structure: poster_path, backdrop_path, title, vote_average, genres, etc.
    const posterUrl = getTMDBPosterUrl(movie.poster_path, 'w500');
    const backdropUrl = getTMDBBackdropUrl(movie.backdrop_path);
    const rating = movie.vote_average ? movie.vote_average.toFixed(1) : 'N/A';
    const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : 'N/A';
    const runtime = movie.runtime ? `${movie.runtime} min` : 'N/A';
    const genres = movie.genres ? movie.genres.map(g => g.name).join(', ') : 'N/A';
    const languages = movie.spoken_languages && movie.spoken_languages.length > 0
        ? movie.spoken_languages[0].english_name
        : 'N/A';

    // Get director and cast from credits
    const director = movie.credits?.crew?.find(person => person.job === 'Director')?.name || 'N/A';
    const cast = movie.credits?.cast?.slice(0, 5).map(actor => actor.name).join(', ') || 'N/A';

    // Find trailer: prioritize "Trailer", but fallback to any YouTube video (Teaser, Clip)
    let trailer = movie.videos?.results?.find(
        (vid) => vid.site === "YouTube" && vid.type === "Trailer"
    );
    if (!trailer) {
        trailer = movie.videos?.results?.find((vid) => vid.site === "YouTube");
    }
    const trailerButtonHtml = trailer
        ? `<button id="watch-trailer-btn" class="btn-trailer" data-key="${trailer.key}">
             <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16" style="pointer-events: none;"><path d="M11.596 8.697l-6.363 3.692c-.54.313-1.233-.066-1.233-.697V4.308c0-.63.692-1.01 1.233-.696l6.363 3.692a.802.802 0 0 1 0 1.393z"/></svg> Trailer
           </button>`
        : '';

    // Build the HTML structure
    movieDetailContent.innerHTML = `
        <div class="movie-hero-container">
            <div class="hero-background" style="background-image: url(${backdropUrl});"></div>
            <div class="hero-overlay"></div>
            
            <div class="hero-content">
                <div class="hero-poster">
                    <img src="${posterUrl}" 
                         alt="${movie.title} Poster" 
                         loading="lazy"
                         onerror="this.onerror=null; this.src='https://via.placeholder.com/300x450.png?text=No+Poster';">
                    ${trailerButtonHtml}
                </div>
                <div class="hero-info">
                    <h1>${movie.title}</h1>
                    
                    <div class="hero-ratings">
                        <span>⭐ ${rating}/10 (TMDB)</span>
                        ${movie.vote_count ? `<span style="margin-left: 10px; font-size: 0.9rem; color: #ccc;">(${movie.vote_count.toLocaleString()} votes)</span>` : ''}
                    </div>
                    
                    <div class="hero-tags">
                        ${movie.adult ? '<span>18+</span>' : '<span>PG</span>'}
                        <span>${languages}</span>
                        ${movie.status ? `<span>${movie.status}</span>` : ''}
                    </div>
                    
                    <div class="hero-meta">
                        <span>${runtime}</span>
                        <span>•</span>
                        <span>${genres}</span>
                        <span>•</span>
                        <span>${releaseYear}</span>
                    </div>
                    
                    <button id="book-now-btn" class="btn-primary btn-book-lg">Book My Seat</button>
                </div>
            </div>
        </div>

        <div class="movie-about-section">
            <h2>About the movie</h2>
            <p>${movie.overview || 'No overview available.'}</p>

            <h3 style="margin-top: 30px;">Cast & Crew</h3>
            <p><strong>Director:</strong> ${director}</p>
            <p><strong>Cast:</strong> ${cast}</p>
            ${movie.production_companies && movie.production_companies.length > 0 ? `
                <p><strong>Production:</strong> ${movie.production_companies.map(c => c.name).join(', ')}</p>
            ` : ''}
            
            <div class="ratings" style="margin-top: 20px;">
                <span><strong>Rating:</strong> ${rating}/10</span>
                <span><strong>Popularity:</strong> ${movie.popularity ? movie.popularity.toFixed(0) : 'N/A'}</span>
                ${movie.budget ? `<span><strong>Budget:</strong> $${movie.budget.toLocaleString()}</span>` : ''}
                ${movie.revenue ? `<span><strong>Revenue:</strong> $${movie.revenue.toLocaleString()}</span>` : ''}
            </div>
        </div>
    `;

    // Add listener to the book button
    document.getElementById('book-now-btn').addEventListener('click', handleBookNowClick);

    // Add listener to trailer button if it exists
    const watchTrailerBtn = document.getElementById('watch-trailer-btn');
    if (watchTrailerBtn) {
        watchTrailerBtn.addEventListener('click', () => {
            openTrailerModal(watchTrailerBtn.dataset.key);
        });
    }
}

/**
 * Closes the trailer modal and stops the video
 */
function closeTrailerModal() {
    trailerModal.style.display = 'none';
    trailerPlayerContainer.innerHTML = ''; // Clears iframe to stop video
}

/**
 * Renders the visual seat map.
 * @param {Array<string>} bookedSeats - Array of booked seat IDs (e.g., ['A1', 'B5']).
 */
function renderSeatMap(bookedSeats = []) {
    seatMapContainer.innerHTML = '';
    appState.selectedSeats = []; // Clear selection on re-render

    const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
    const seatsPerRow = 10;

    rows.forEach(row => {
        for (let i = 1; i <= seatsPerRow; i++) {
            const seatId = `${row}${i}`;
            const seat = document.createElement('div');
            seat.className = 'seat';
            seat.dataset.seatId = seatId;
            seat.textContent = seatId;

            // In reschedule mode, treat original seats as available (they'll be released)
            const isOriginalSeat = appState.isRescheduling && appState.originalSeats.includes(seatId);
            const isBookedByOthers = bookedSeats.includes(seatId) && !isOriginalSeat;

            if (isBookedByOthers) {
                seat.classList.add('booked');
            } else {
                seat.classList.add('available');
                // Pre-select original seats in reschedule mode
                if (isOriginalSeat) {
                    seat.classList.add('selected');
                    appState.selectedSeats.push(seatId);
                }
            }
            seatMapContainer.appendChild(seat);
        }
    });
    updateBookingSummary();
}

/**
 * Renders the date selector buttons
 */
function renderDateSelector() {
    dateSelector.innerHTML = '';
    const days = getNext5Days();

    days.forEach((day, index) => {
        const btn = document.createElement('button');
        btn.className = 'date-btn';
        if (index === 0 && !appState.selectedDate) {
            btn.classList.add('active');
            appState.selectedDate = day.dateStr;
        } else if (appState.selectedDate === day.dateStr) {
            btn.classList.add('active');
        }

        btn.innerHTML = `
            <div class="date-day">${day.dayName}</div>
            <div class="date-full">${day.fullDate}</div>
        `;

        btn.addEventListener('click', () => handleDateSelect(day.dateStr));
        dateSelector.appendChild(btn);
    });
}

/**
 * Renders the showtime selector buttons
 * @param {string} dateStr - Selected date in YYYY-MM-DD format
 */
function renderShowtimeSelector(dateStr) {
    showtimeButtons.innerHTML = '';
    const availableTimes = getAvailableShowtimes(dateStr);

    SHOWTIMES.forEach(time => {
        const btn = document.createElement('button');
        btn.className = 'showtime-btn';
        btn.textContent = formatTime(time);

        const isAvailable = availableTimes.includes(time);
        if (!isAvailable) {
            btn.disabled = true;
        }

        if (appState.selectedTime === time) {
            btn.classList.add('active');
        }

        btn.addEventListener('click', () => {
            if (isAvailable) {
                handleShowtimeSelect(time);
            }
        });

        showtimeButtons.appendChild(btn);
    });
}

/**
 * Formats time from 24h to 12h format
 * @param {string} time - Time in HH:MM format
 * @returns {string} - Formatted time (e.g., "10:00 AM")
 */
function formatTime(time) {
    const [hour, minute] = time.split(':').map(Number);
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minute.toString().padStart(2, '0')} ${period}`;
}

/**
 * Handles date selection
 * @param {string} dateStr - Selected date in YYYY-MM-DD format
 */
async function handleDateSelect(dateStr) {
    appState.selectedDate = dateStr;
    appState.selectedTime = null; // Reset showtime when date changes
    appState.selectedSeats = []; // Reset seats

    renderDateSelector();
    renderShowtimeSelector(dateStr);

    // Clear seat map until showtime is selected
    seatMapContainer.innerHTML = '<p style="text-align: center; padding: 40px; color: #999;">Please select a showtime first</p>';

    updateBookingSummary();
}

/**
 * Handles showtime selection
 * @param {string} time - Selected time in HH:MM format
 */
async function handleShowtimeSelect(time) {
    appState.selectedTime = time;
    appState.selectedSeats = []; // Reset seats when showtime changes

    renderShowtimeSelector(appState.selectedDate);

    // Load seats for this specific show
    showLoader(true);
    try {
        const movieId = appState.currentMovie.id;
        const movieTitle = appState.currentMovie.title;
        const showId = `${movieId}_${appState.selectedDate}_${time}`;

        const showData = await getOrCreateMockShow(showId, movieId, movieTitle, appState.selectedDate, time);

        appState.currentShowId = showId;
        appState.currentShowData = showData;
        appState.pricePerSeat = showData.pricePerSeat || 12.50;

        renderSeatMap(showData.bookedSeats);
    } catch (error) {
        console.error("Error loading show data:", error);
        alert("Error loading seats: " + error.message);
    }
    showLoader(false);

    updateBookingSummary();
}

/**
 * Updates the booking summary sidebar with selected seats and total.
 */
function updateBookingSummary() {
    const selectedCount = appState.selectedSeats.length;
    const total = (selectedCount * appState.pricePerSeat).toFixed(2);

    summaryMovieTitle.textContent = appState.currentMovie.title;
    summaryDate.textContent = appState.selectedDate ? new Date(appState.selectedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not selected';
    summaryTime.textContent = appState.selectedTime ? formatTime(appState.selectedTime) : 'Not selected';
    summarySeatCount.textContent = selectedCount;
    summaryTotalPrice.textContent = total;

    // In reschedule mode, check if exactly maxSeats are selected
    const isValid = appState.isRescheduling
        ? selectedCount === appState.maxSeats && appState.selectedDate && appState.selectedTime
        : selectedCount > 0 && appState.selectedDate && appState.selectedTime;

    proceedToPaymentBtn.disabled = !isValid;

    // Change button text based on mode
    if (appState.isRescheduling) {
        proceedToPaymentBtn.textContent = 'Confirm Reschedule';
    } else {
        proceedToPaymentBtn.textContent = 'Proceed to Payment';
    }
}

/**
 * Renders the user's list of bookings.
 * @param {Array<Object>} bookings - Array of booking documents from Firestore.
 * @param {string} userNumericId - The user's numeric ID for QR code generation.
 */
function renderMyBookings(bookings, userNumericId = '--------') {
    myBookingsList.innerHTML = '';
    if (bookings.length === 0) {
        myBookingsList.innerHTML = '<p>You have no active bookings.</p>';
        return;
    }

    bookings.forEach(booking => {
        const card = document.createElement('div');
        card.className = 'booking-card';

        // Format date and time if available
        let dateTimeStr = '';
        if (booking.showDate && booking.showTime) {
            const date = new Date(booking.showDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const time = formatTime(booking.showTime);
            dateTimeStr = `<p><strong>Show:</strong> ${date} at ${time}</p>`;
        }

        card.innerHTML = `
            <div class="booking-info">
                <h4>${booking.movieTitle}</h4>
                ${dateTimeStr}
                <p><strong>Seats:</strong> ${booking.seats.join(', ')}</p>
                <p><strong>Total:</strong> $${booking.amount.toFixed(2)}</p>
                <p><strong>Booking ID:</strong> ${booking.id}</p>
                ${booking.verificationCode ? `<p style="font-size: 0.85rem; color: #666;"><strong>Verification:</strong> ${booking.verificationCode}</p>` : ''}
                ${booking.rescheduled ? '<p style="color: #ff9800; font-weight: bold;">⚠ Already rescheduled</p>' : ''}
            </div>
            <div class="booking-actions">
                <button 
                    class="qr-btn" 
                    data-booking='${JSON.stringify(booking)}'
                    data-user-numeric-id="${userNumericId}"
                >View QR Code</button>
                <button 
                    class="reschedule-btn" 
                    data-booking-id="${booking.id}"
                    data-show-id="${booking.showId}"
                    data-movie-id="${booking.movieId}"
                    data-movie-title="${booking.movieTitle}"
                    data-show-date="${booking.showDate}"
                    data-show-time="${booking.showTime}"
                    data-seats='${JSON.stringify(booking.seats)}'
                    data-rescheduled="${booking.rescheduled || false}"
                >Reschedule</button>
                <button 
                    class="transfer-btn" 
                    data-booking-id="${booking.id}"
                    data-movie-title="${booking.movieTitle}"
                    data-show-date="${booking.showDate}"
                    data-show-time="${booking.showTime}"
                >Transfer Ticket</button>
                <button 
                    class="cancel-btn" 
                    data-booking-id="${booking.id}"
                    data-show-id="${booking.showId}"
                    data-seats='${JSON.stringify(booking.seats)}'
                >Cancel Booking</button>
            </div>
        `;
        myBookingsList.appendChild(card);
    });
}

/**
 * Generates a unique 8-digit numeric user ID
 * @returns {Promise<string>} - An 8-digit user ID
 */
async function generateUniqueUserId() {
    let isUnique = false;
    let numericUserId = '';

    while (!isUnique) {
        // Generate random 8-digit number (10000000 - 99999999)
        numericUserId = String(Math.floor(10000000 + Math.random() * 90000000));

        // Check if this ID already exists
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("numericUserId", "==", numericUserId));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            isUnique = true;
        }
    }

    return numericUserId;
}

/**
 * Gets user data by numeric user ID
 * @param {string} numericUserId - The 8-digit user ID
 * @returns {Promise<Object|null>} - User data or null if not found
 */
async function getUserByNumericId(numericUserId) {
    try {
        const usersRef = collection(db, "users");
        const q = query(usersRef, where("numericUserId", "==", numericUserId));
        const querySnapshot = await getDocs(q);

        if (!querySnapshot.empty) {
            const userDoc = querySnapshot.docs[0];
            return { id: userDoc.id, ...userDoc.data() };
        }
        return null;
    } catch (error) {
        console.error("Error fetching user by numeric ID:", error);
        return null;
    }
}

/**
 * Generates a secure hash for booking verification
 * @param {Object} bookingData - The booking data object
 * @returns {string} - A verification string
 */
function generateSecureBookingHash(bookingData) {
    const dataString = `${bookingData.id}|${bookingData.userId}|${bookingData.movieTitle}|${bookingData.showDate}|${bookingData.showTime}|${bookingData.seats.join(',')}|${bookingData.amount}`;
    // Simple hash for demo - in production, use proper encryption
    let hash = 0;
    for (let i = 0; i < dataString.length; i++) {
        const char = dataString.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36).toUpperCase();
}

/**
 * Generates QR code data for a booking
 * @param {Object} bookingData - The booking data
 * @param {string} userNumericId - The user's numeric ID
 * @returns {Object} - QR code data object
 */
async function generateQRCode(bookingData, userNumericId) {
    // Use verification code from database if available, otherwise generate new one
    const verificationHash = bookingData.verificationCode || generateSecureBookingHash(bookingData);

    const qrData = {
        bookingId: bookingData.id,
        movieTitle: bookingData.movieTitle,
        showDate: bookingData.showDate,
        showTime: bookingData.showTime,
        seats: bookingData.seats,
        seatCount: bookingData.seats.length,
        amount: bookingData.amount,
        ownerUserId: userNumericId,
        verificationCode: verificationHash,
        generatedAt: new Date().toISOString()
    };

    return qrData;
}

/**
 * Creates a mock show document in Firestore if one doesn't exist.
 * This is crucial for the MVP to work without a real "show creation" admin.
 * @param {string} showId - The ID for the show document.
 * @param {string} movieId - The TMDB ID of the movie.
 * @param {string} movieTitle - The title of the movie.
 * @param {string} date - The show date in YYYY-MM-DD format.
 * @param {string} time - The show time in HH:MM format.
 * @returns {Promise<Object>} - The data of the (newly created or existing) show.
 */
async function getOrCreateMockShow(showId, movieId, movieTitle, date, time) {
    const showRef = doc(db, "shows", showId);
    let showSnap = await getDoc(showRef);

    if (!showSnap.exists()) {
        console.log(`Creating mock show: ${showId}`);
        const newShowData = {
            movieId: movieId,
            movieTitle: movieTitle,
            showDate: date,
            showTime: time,
            datetime: serverTimestamp(),
            pricePerSeat: appState.pricePerSeat, // Use default
            bookedSeats: [] // Initially empty
        };
        await setDoc(showRef, newShowData);
        showSnap = await getDoc(showRef); // Re-fetch to get server data
    }

    return showSnap.data();
}

/**
 * Atomically books seats using a Firestore transaction.
 * @param {string} showId - The Firestore document ID for the show.
 * @param {string} userId - The Firebase Auth user ID.
 * @param {Array<string>} selectedSeats - Array of seat IDs to book.
 * @param {number} amount - The total cost.
 * @param {string} movieTitle - The title of the movie.
 * @returns {Promise<string>} - The new booking ID.
 */
async function bookSeats(showId, userId, selectedSeats, amount, movieTitle) {
    const showRef = doc(db, "shows", showId);
    // Create a new booking ref with an auto-generated ID
    const bookingRef = doc(collection(db, "bookings"));

    try {
        const newBookingId = await runTransaction(db, async (tx) => {
            const showSnap = await tx.get(showRef);
            if (!showSnap.exists()) {
                throw new Error("Show not found!");
            }

            const showData = showSnap.data();
            const booked = showData.bookedSeats || [];

            // 1. Check for conflicts
            const conflict = selectedSeats.some(seat => booked.includes(seat));
            if (conflict) {
                const conflictingSeat = selectedSeats.find(seat => booked.includes(seat));
                throw new Error(`Seat ${conflictingSeat} is no longer available. Please select again.`);
            }

            // 2. Atomically update show's booked seats
            // Using arrayUnion for safety, though direct array merge is also fine
            // We'll use the spread operator as in the prompt's example
            const newBookedSeats = [...booked, ...selectedSeats];
            tx.update(showRef, { bookedSeats: newBookedSeats });

            // 3. Generate verification code
            const tempBookingData = {
                id: bookingRef.id,
                userId: userId,
                movieTitle: movieTitle,
                showDate: appState.selectedDate,
                showTime: appState.selectedTime,
                seats: selectedSeats,
                amount: amount
            };
            const verificationCode = generateSecureBookingHash(tempBookingData);

            // 4. Atomically create the new booking with verification code
            tx.set(bookingRef, {
                userId: userId,
                showId: showId,
                movieId: appState.currentMovie.id,
                movieTitle: movieTitle,
                showDate: appState.selectedDate,
                showTime: appState.selectedTime,
                seats: selectedSeats,
                amount: amount,
                status: "booked",
                rescheduled: false,
                verificationCode: verificationCode,
                createdAt: serverTimestamp(),
                verificationUpdatedAt: serverTimestamp()
            });

            return bookingRef.id;
        });

        return newBookingId;

    } catch (error) {
        console.error("Booking transaction failed: ", error);
        throw error; // Re-throw to be caught by caller
    }
}

/**
 * Atomically cancels a booking and releases seats using a transaction.
 * @param {string} bookingId - The ID of the booking to cancel.
 *@param {string} showId - The ID of the show to update.
 * @param {Array<string>} seatsToCancel - The seats to release.
 */
async function cancelBooking(bookingId, showId, seatsToCancel) {
    const showRef = doc(db, "shows", showId);
    const bookingRef = doc(db, "bookings", bookingId);

    try {
        await runTransaction(db, async (tx) => {

            // --- 1. READ FIRST ---
            // Get the show document to read its current booked seats.
            const showSnap = await tx.get(showRef);

            // --- 2. PREPARE WRITES ---
            // (No data from the read is needed to cancel the booking,
            // but we'll prepare the seat update logic)
            let newBookedSeats = [];
            let showExists = showSnap.exists();

            if (showExists) {
                const showData = showSnap.data();
                const booked = showData.bookedSeats || [];

                // Filter out the seats that are being cancelled
                newBookedSeats = booked.filter(seat => !seatsToCancel.includes(seat));
            } else {
                // Show doc missing? Log error but still allow cancellation.
                console.warn(`Show ${showId} not found during cancellation.`);
            }

            // --- 3. EXECUTE ALL WRITES ---

            // WRITE 1: Update the booking status to "cancelled"
            tx.update(bookingRef, { status: "cancelled" });

            // WRITE 2: Update the show's seat list (if the show existed)
            if (showExists) {
                tx.update(showRef, { bookedSeats: newBookedSeats });
            }
        });
        console.log("Booking cancelled and seats released.");
    } catch (error) {
        console.error("Cancellation transaction failed: ", error);
        throw error;
    }
}

/**
 * Atomically transfers a booking to another user.
 * @param {string} bookingId - The ID of the booking to transfer.
 * @param {string} newUserId - The Firebase UID of the recipient.
 * @returns {Promise<void>}
 */
async function transferTicket(bookingId, newUserId) {
    const bookingRef = doc(db, "bookings", bookingId);

    try {
        await runTransaction(db, async (tx) => {
            const bookingSnap = await tx.get(bookingRef);

            if (!bookingSnap.exists()) {
                throw new Error("Booking not found!");
            }

            const bookingData = bookingSnap.data();

            // Generate new verification code for transferred booking
            const updatedBookingData = {
                id: bookingId,
                userId: newUserId,
                movieTitle: bookingData.movieTitle,
                showDate: bookingData.showDate,
                showTime: bookingData.showTime,
                seats: bookingData.seats,
                amount: bookingData.amount
            };
            const newVerificationCode = generateSecureBookingHash(updatedBookingData);

            // Update booking to new owner with new verification code
            tx.update(bookingRef, {
                userId: newUserId,
                transferredAt: serverTimestamp(),
                originalOwnerId: bookingData.userId,
                verificationCode: newVerificationCode,
                verificationUpdatedAt: serverTimestamp()
            });
        });

        console.log("Ticket transferred successfully.");

    } catch (error) {
        console.error("Transfer transaction failed:", error);
        throw error;
    }
}

/**
 * Atomically reschedules a booking using a Firestore transaction.
 * Releases old seats, reserves new seats, updates booking with rescheduled flag.
 * @param {string} bookingId - The ID of the booking being rescheduled.
 * @param {string} oldShowId - The original show ID.
 * @param {string} newShowId - The new show ID.
 * @param {Array<string>} oldSeats - Original seat IDs to release.
 * @param {Array<string>} newSeats - New seat IDs to reserve.
 * @param {string} newDate - New show date (YYYY-MM-DD).
 * @param {string} newTime - New show time (HH:MM).
 * @returns {Promise<void>}
 */
async function rescheduleBooking(bookingId, oldShowId, newShowId, oldSeats, newSeats, newDate, newTime) {
    const oldShowRef = doc(db, "shows", oldShowId);
    const newShowRef = doc(db, "shows", newShowId);
    const bookingRef = doc(db, "bookings", bookingId);

    try {
        await runTransaction(db, async (tx) => {
            // --- 1. READ PHASE ---
            const oldShowSnap = await tx.get(oldShowRef);
            const newShowSnap = await tx.get(newShowRef);
            const bookingSnap = await tx.get(bookingRef);

            // Validate booking exists
            if (!bookingSnap.exists()) {
                throw new Error("Booking not found!");
            }

            const bookingData = bookingSnap.data();

            // Double-check not already rescheduled
            if (bookingData.rescheduled === true) {
                throw new Error("This booking has already been rescheduled.");
            }

            // Validate new show exists
            if (!newShowSnap.exists()) {
                throw new Error("New show not found!");
            }

            const newShowData = newShowSnap.data();
            const currentlyBooked = newShowData.bookedSeats || [];

            // --- 2. CHECK FOR CONFLICTS ---
            const conflict = newSeats.some(seat => currentlyBooked.includes(seat) && !oldSeats.includes(seat));
            if (conflict) {
                const conflictingSeat = newSeats.find(seat => currentlyBooked.includes(seat) && !oldSeats.includes(seat));
                throw new Error(`Seat ${conflictingSeat} is no longer available. Please select different seats.`);
            }

            // --- 3. PREPARE NEW SEAT LISTS ---
            let updatedOldShowSeats = [];
            if (oldShowSnap.exists()) {
                const oldShowData = oldShowSnap.data();
                const oldBooked = oldShowData.bookedSeats || [];
                // Remove old seats from old show
                updatedOldShowSeats = oldBooked.filter(seat => !oldSeats.includes(seat));
            }

            // For new show, handle case where old and new show are the same
            let updatedNewShowSeats;
            if (oldShowId === newShowId) {
                // Same show - just swap seats
                updatedNewShowSeats = currentlyBooked.filter(seat => !oldSeats.includes(seat));
                updatedNewShowSeats.push(...newSeats);
            } else {
                // Different show - add new seats
                updatedNewShowSeats = [...currentlyBooked, ...newSeats];
            }

            // --- 4. EXECUTE WRITES ---
            // Update old show (release old seats) - only if different shows
            if (oldShowId !== newShowId && oldShowSnap.exists()) {
                tx.update(oldShowRef, { bookedSeats: updatedOldShowSeats });
            }

            // Update new show (lock new seats)
            tx.update(newShowRef, { bookedSeats: updatedNewShowSeats });

            // Generate new verification code for rescheduled booking
            const updatedBookingData = {
                id: bookingId,
                userId: bookingData.userId,
                movieTitle: bookingData.movieTitle,
                showDate: newDate,
                showTime: newTime,
                seats: newSeats,
                amount: bookingData.amount
            };
            const newVerificationCode = generateSecureBookingHash(updatedBookingData);

            // Update booking record with new verification code
            tx.update(bookingRef, {
                showId: newShowId,
                showDate: newDate,
                showTime: newTime,
                seats: newSeats,
                rescheduled: true,
                rescheduledAt: serverTimestamp(),
                verificationCode: newVerificationCode,
                verificationUpdatedAt: serverTimestamp()
            });
        });

        console.log("Booking rescheduled successfully.");

    } catch (error) {
        console.error("Reschedule transaction failed:", error);
        throw error;
    }
}

/**
 * Loads the home page with a hardcoded list of featured movies.
 */
async function loadHomePage() {
    showLoader(true);
    showPage('page-home');

    // Featured movie IDs from TMDB
    const featuredIds = [
        1080365,  // Beverly Hills Cop: Axel F
        37799,   // Mufasa: The Lion King
        1068452,  // Sonic the Hedgehog 3
        894803,   // Wicked
        389,      // 12 Angry Men
        129,      // Spirited Away
        19404,    // Dilwale Dulhania Le Jayenge
        1196348,   // Gladiator II
        550,      // Fight Club
        157336    // Interstellar
    ];

    try {
        const moviePromises = featuredIds.map(id => fetchMovieById(id));
        const movies = await Promise.all(moviePromises);
        renderMovieGrid(movies);
    } catch (error) {
        console.error("Failed to load featured movies:", error);
        movieGrid.innerHTML = '<p>Could not load featured movies. Please try again later.</p>';
    }
    showLoader(false);
}

/**
 * Handles the search form submission.
 * @param {Event} e - The form submit event.
 */
async function handleSearch(e) {
    e.preventDefault();
    const searchTerm = searchInput.value.trim();
    if (!searchTerm) return;

    showLoader(true);
    const movies = await fetchMoviesBySearch(searchTerm);
    renderMovieGrid(movies);
    showPage('page-home'); // Ensure home page is visible for results
    searchInput.value = ''; // Clear input
    showLoader(false);
}

/**
 * Handles clicking on a movie card in the grid.
 * @param {Event} e - The click event.
 */
async function handleMovieCardClick(e) {
    const card = e.target.closest('.movie-card');
    if (!card) return;

    const movieId = card.dataset.movieId;
    if (!movieId) return;

    showLoader(true);
    try {
        appState.currentMovie = await fetchMovieById(movieId);
        renderMovieDetail(appState.currentMovie);
        showPage('page-details');
    } catch (error) {
        alert("Error loading movie details: " + error.message);
    }
    showLoader(false);
}

/**
 * Handles the "Book My Seat" button click.
 */
async function handleBookNowClick() {
    if (!currentUser) {
        alert("Please log in to book tickets.");
        showPage('page-auth');
        return;
    }

    showLoader(true);
    try {
        // Reset selection state
        appState.selectedDate = null;
        appState.selectedTime = null;
        appState.selectedSeats = [];
        appState.currentShowId = null;
        appState.currentShowData = null;

        // Render date selector (will auto-select today)
        renderDateSelector();

        // Render showtime selector for today
        const days = getNext5Days();
        renderShowtimeSelector(days[0].dateStr);

        // Show placeholder in seat map
        seatMapContainer.innerHTML = '<p style="text-align: center; padding: 40px; color: #999;">Please select a showtime first</p>';

        // Update summary
        updateBookingSummary();

        showPage('page-seat-selection');

    } catch (error) {
        console.error("Error preparing seat selection:", error);
        alert("Error: " + error.message);
    }
    showLoader(false);
}

/**
 * Handles clicking on a seat in the seat map.
 * @param {Event} e - The click event.
 */
function handleSeatClick(e) {
    const seat = e.target.closest('.seat');
    if (!seat || !seat.classList.contains('available')) return;

    const seatId = seat.dataset.seatId;
    const isSelected = seat.classList.contains('selected');

    // In reschedule mode, enforce max seat limit
    if (appState.isRescheduling && !isSelected) {
        if (appState.selectedSeats.length >= appState.maxSeats) {
            alert(`You can only select ${appState.maxSeats} seat(s) for rescheduling (same as your original booking).`);
            return;
        }
    }

    seat.classList.toggle('selected');

    if (seat.classList.contains('selected')) {
        appState.selectedSeats.push(seatId);
    } else {
        appState.selectedSeats = appState.selectedSeats.filter(s => s !== seatId);
    }

    updateBookingSummary();
}

/**
 * Handles submission of the mock payment form.
 * @param {Event} e - The form submit event.
 */
async function handlePaymentSubmit(e) {
    e.preventDefault();
    if (appState.selectedSeats.length === 0) {
        alert("Please select at least one seat.");
        return;
    }

    showLoader(true);

    const { currentShowId, selectedSeats, pricePerSeat, currentMovie, isRescheduling, originalBookingId, originalSeats, selectedDate, selectedTime } = appState;
    const userId = currentUser.uid;
    const amount = selectedSeats.length * pricePerSeat;
    const movieTitle = currentMovie.title;

    try {
        if (isRescheduling) {
            // Reschedule flow
            const rescheduleData = JSON.parse(sessionStorage.getItem('rescheduleData') || '{}');
            const oldShowId = rescheduleData.originalShowId;

            await rescheduleBooking(
                originalBookingId,
                oldShowId,
                currentShowId,
                originalSeats,
                selectedSeats,
                selectedDate,
                selectedTime
            );

            alert("Booking Rescheduled Successfully!\nYour seats have been updated.");

            // Clear reschedule data
            sessionStorage.removeItem('rescheduleData');
            appState.isRescheduling = false;
            appState.originalBookingId = null;
            appState.originalSeats = [];
            appState.maxSeats = null;

        } else {
            // Normal booking flow
            const bookingId = await bookSeats(currentShowId, userId, selectedSeats, amount, movieTitle);
            alert(`Booking Confirmed!\nYour Booking ID is: ${bookingId}`);
        }

        // Reset state
        appState.selectedSeats = [];

        // Go to "My Tickets"
        await loadMyTickets(); // Reload to show updated ticket
        showPage('page-my-tickets');

    } catch (error) {
        console.error(isRescheduling ? "Reschedule failed:" : "Booking failed:", error);
        alert((isRescheduling ? "Reschedule Failed: " : "Booking Failed: ") + error.message);
        // On conflict, refresh seat map
        if (error.message.includes("is no longer available")) {
            const showData = await getDoc(doc(db, "shows", currentShowId));
            renderSeatMap(showData.data().bookedSeats);
        }
    }

    showLoader(false);
}

/**
 * Loads and displays the user's active bookings.
 */
async function loadMyTickets() {
    if (!currentUser) {
        showPage('page-auth');
        return;
    }

    showLoader(true);
    showPage('page-my-tickets');

    try {
        // Fetch and display user's numeric ID
        const userDocRef = doc(db, "users", currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);
        const displayNumericUserId = document.getElementById('display-numeric-user-id');

        if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            if (userData.numericUserId) {
                displayNumericUserId.textContent = userData.numericUserId;
            } else {
                displayNumericUserId.textContent = 'Not assigned';
            }
        } else {
            displayNumericUserId.textContent = 'Not assigned';
        }

        const bookingsCol = collection(db, "bookings");
        const q = query(bookingsCol,
            where("userId", "==", currentUser.uid),
            where("status", "==", "booked")
        );

        const querySnapshot = await getDocs(q);
        const bookings = [];
        querySnapshot.forEach((doc) => {
            bookings.push({ id: doc.id, ...doc.data() });
        });

        // Get user's numeric ID for QR codes
        const currentUserNumericId = userDocSnap.exists() && userDocSnap.data().numericUserId
            ? userDocSnap.data().numericUserId
            : '--------';

        renderMyBookings(bookings, currentUserNumericId);

    } catch (error) {
        console.error("Error loading tickets:", error);
        myBookingsList.innerHTML = '<p>Error loading your bookings. Please try again.</p>';
    }
    showLoader(false);
}

/**
 * Handles clicking the "Cancel Booking" button.
 * @param {Event} e - The click event.
 */
async function handleCancelBooking(e) {
    const cancelBtn = e.target.closest('.cancel-btn');
    if (!cancelBtn) return;

    const { bookingId, showId, seats } = cancelBtn.dataset;
    const seatsToCancel = JSON.parse(seats);

    if (confirm("Are you sure you want to cancel this booking?")) {
        showLoader(true);
        try {
            await cancelBooking(bookingId, showId, seatsToCancel);
            alert("Booking cancelled successfully.");
            await loadMyTickets(); // Refresh the list
        } catch (error) {
            console.error("Cancellation failed:", error);
            alert("Error: " + error.message);
        }
        showLoader(false);
    }
}

/**
 * Handles confirming a reschedule (after seat selection).
 */
async function handleRescheduleConfirm() {
    if (appState.selectedSeats.length !== appState.maxSeats) {
        alert(`Please select exactly ${appState.maxSeats} seat(s) to reschedule.`);
        return;
    }

    showLoader(true);

    const {
        originalBookingId,
        currentShowId,
        selectedSeats,
        selectedDate,
        selectedTime,
        originalSeats
    } = appState;

    // Get original show ID from sessionStorage
    const rescheduleData = JSON.parse(sessionStorage.getItem('rescheduleData'));
    const originalShowId = rescheduleData.originalShowId;

    try {
        await rescheduleBooking(
            originalBookingId,
            originalShowId,
            currentShowId,
            originalSeats,
            selectedSeats,
            selectedDate,
            selectedTime
        );

        alert("Booking rescheduled successfully!\nNo additional payment required.");

        // Clear reschedule mode
        appState.isRescheduling = false;
        appState.originalBookingId = null;
        appState.originalSeats = [];
        appState.maxSeats = null;
        appState.selectedSeats = [];
        sessionStorage.removeItem('rescheduleData');

        // Reload and show My Tickets
        await loadMyTickets();
        showPage('page-my-tickets');

    } catch (error) {
        console.error("Reschedule failed:", error);
        alert("Reschedule Failed: " + error.message);

        // If seat conflict, refresh the seat map
        if (error.message.includes("is no longer available")) {
            const showData = await getDoc(doc(db, "shows", currentShowId));
            renderSeatMap(showData.data().bookedSeats);
        }
    }

    showLoader(false);
}

/**
 * Handles clicking the "Transfer Ticket" button.
 * @param {Event} e - The click event.
 */
async function handleTransferClick(e) {
    const transferBtn = e.target.closest('.transfer-btn');
    if (!transferBtn) return;

    const { bookingId, movieTitle, showDate, showTime } = transferBtn.dataset;

    // Check if transfer is allowed (must be more than 30 minutes before show)
    const showDateTime = new Date(`${showDate}T${showTime}:00`);
    const now = new Date();
    const minutesUntilShow = (showDateTime - now) / (1000 * 60);

    if (minutesUntilShow < 30) {
        alert("Cannot transfer ticket. Transfers are not allowed within 30 minutes of show time.");
        return;
    }

    // Create modal HTML
    const modalHTML = `
        <div id="transfer-modal" class="transfer-modal">
            <div class="transfer-modal-content">
                <h3>Transfer Ticket</h3>
                <p>Movie: <strong>${movieTitle}</strong></p>
                <p>Enter recipient's User ID:</p>
                <input type="text" id="recipient-user-id" placeholder="Enter 8-digit User ID" maxlength="8" pattern="[0-9]{8}" />
                <div id="recipient-info" style="display: none; margin-top: 10px; padding: 10px; background: #e3f2fd; border-radius: 4px;">
                    <p><strong>Recipient:</strong> <span id="recipient-email"></span></p>
                </div>
                <div class="transfer-modal-actions">
                    <button id="search-recipient-btn" class="btn-primary">Search</button>
                    <button id="confirm-transfer-btn" class="btn-primary" style="display: none;">Transfer Ticket</button>
                    <button id="cancel-transfer-btn" class="btn-secondary">Cancel</button>
                </div>
            </div>
        </div>
    `;

    // Add modal to body
    document.body.insertAdjacentHTML('beforeend', modalHTML);

    const modal = document.getElementById('transfer-modal');
    const recipientInput = document.getElementById('recipient-user-id');
    const recipientInfo = document.getElementById('recipient-info');
    const recipientEmailSpan = document.getElementById('recipient-email');
    const searchBtn = document.getElementById('search-recipient-btn');
    const confirmBtn = document.getElementById('confirm-transfer-btn');
    const cancelBtn = document.getElementById('cancel-transfer-btn');

    let recipientUid = null;

    // Search for recipient
    searchBtn.addEventListener('click', async () => {
        const numericUserId = recipientInput.value.trim();

        if (!/^\d{8}$/.test(numericUserId)) {
            alert('Please enter a valid 8-digit User ID.');
            return;
        }

        if (numericUserId === await getCurrentUserNumericId()) {
            alert('You cannot transfer a ticket to yourself.');
            return;
        }

        showLoader(true);
        try {
            const recipientUser = await getUserByNumericId(numericUserId);

            if (!recipientUser) {
                alert('User not found. Please check the User ID and try again.');
                recipientInfo.style.display = 'none';
                confirmBtn.style.display = 'none';
                recipientUid = null;
            } else {
                recipientEmailSpan.textContent = recipientUser.email;
                recipientInfo.style.display = 'block';
                confirmBtn.style.display = 'inline-block';
                recipientUid = recipientUser.uid;
            }
        } catch (error) {
            console.error('Error searching for user:', error);
            alert('Error searching for user: ' + error.message);
        }
        showLoader(false);
    });

    // Confirm transfer
    confirmBtn.addEventListener('click', async () => {
        if (!recipientUid) return;

        if (confirm(`Transfer this ticket to ${recipientEmailSpan.textContent}?`)) {
            showLoader(true);
            try {
                await transferTicket(bookingId, recipientUid);
                alert('Ticket transferred successfully!');
                modal.remove();
                await loadMyTickets(); // Refresh the list
            } catch (error) {
                console.error('Transfer failed:', error);
                alert('Transfer failed: ' + error.message);
            }
            showLoader(false);
        }
    });

    // Cancel
    cancelBtn.addEventListener('click', () => {
        modal.remove();
    });

    // Close on outside click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
}

/**
 * Gets the current user's numeric ID
 * @returns {Promise<string|null>}
 */
async function getCurrentUserNumericId() {
    if (!currentUser) return null;

    try {
        const userDocRef = doc(db, "users", currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
            return userDocSnap.data().numericUserId || null;
        }
    } catch (error) {
        console.error('Error getting current user numeric ID:', error);
    }
    return null;
}

/**
 * Handles clicking the "View QR Code" button.
 * @param {Event} e - The click event.
 */
async function handleViewQRCode(e) {
    const qrBtn = e.target.closest('.qr-btn');
    if (!qrBtn) return;

    const bookingData = JSON.parse(qrBtn.dataset.booking);
    const userNumericId = qrBtn.dataset.userNumericId;

    showLoader(true);

    try {
        const qrData = await generateQRCode(bookingData, userNumericId);
        const qrDataString = JSON.stringify(qrData);

        // Format date and time for display
        const formattedDate = new Date(bookingData.showDate).toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        const formattedTime = formatTime(bookingData.showTime);

        // Create modal HTML
        const modalHTML = `
            <div id="qr-modal" class="qr-modal">
                <div class="qr-modal-content">
                    <button id="close-qr-modal" class="qr-close-btn">&times;</button>
                    <h3>🎬 Ticket QR Code</h3>
                    
                    <div class="qr-ticket-info">
                        <h4>${bookingData.movieTitle}</h4>
                        <p><strong>Date:</strong> ${formattedDate}</p>
                        <p><strong>Time:</strong> ${formattedTime}</p>
                        <p><strong>Seats:</strong> ${bookingData.seats.join(', ')}</p>
                        <p><strong>Total Seats:</strong> ${bookingData.seats.length}</p>
                        <p><strong>Owner ID:</strong> <span style="color: #007bff; font-weight: bold;">${userNumericId}</span></p>
                        <p style="font-size: 0.85rem; color: #666; margin-top: 10px;"><strong>Verification Code:</strong> ${qrData.verificationCode}</p>
                    </div>
                    
                    <div id="qr-code-container" class="qr-code-display"></div>
                    
                    <p class="qr-instructions">Show this QR code to the staff at the cinema entrance for verification</p>
                    
                    <button id="download-qr-btn" class="btn-primary">Download QR Code</button>
                </div>
            </div>
        `;

        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        // Generate QR code
        const qrContainer = document.getElementById('qr-code-container');
        new QRCode(qrContainer, {
            text: qrDataString,
            width: 256,
            height: 256,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });

        const modal = document.getElementById('qr-modal');
        const closeBtn = document.getElementById('close-qr-modal');
        const downloadBtn = document.getElementById('download-qr-btn');

        // Close modal
        closeBtn.addEventListener('click', () => {
            modal.remove();
        });

        // Close on outside click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });

        // Download QR code
        downloadBtn.addEventListener('click', () => {
            const canvas = qrContainer.querySelector('canvas');
            if (canvas) {
                const url = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = url;
                a.download = `ticket-${bookingData.id}.png`;
                a.click();
            }
        });

    } catch (error) {
        console.error('Error generating QR code:', error);
        alert('Error generating QR code: ' + error.message);
    }

    showLoader(false);
}

/**
 * Handles clicking the "Reschedule" button.
 * @param {Event} e - The click event.
 */
async function handleRescheduleClick(e) {
    const rescheduleBtn = e.target.closest('.reschedule-btn');
    if (!rescheduleBtn) return;

    const {
        bookingId,
        showId,
        movieId,
        movieTitle,
        showDate,
        showTime,
        seats,
        rescheduled
    } = rescheduleBtn.dataset;

    const originalSeats = JSON.parse(seats);

    showLoader(true);

    try {
        // 1. Fetch the latest booking data from Firestore
        const bookingRef = doc(db, "bookings", bookingId);
        const bookingSnap = await getDoc(bookingRef);

        if (!bookingSnap.exists()) {
            throw new Error("Booking not found!");
        }

        const bookingData = bookingSnap.data();

        // 2. Check if already rescheduled
        if (bookingData.rescheduled === true) {
            alert("This booking has already been rescheduled. You can only reschedule once.");
            showLoader(false);
            return;
        }

        // 3. Check 2-hour rule
        const showDateTime = new Date(`${showDate}T${showTime}:00`);
        const now = new Date();
        const hoursUntilShow = (showDateTime - now) / (1000 * 60 * 60);

        if (hoursUntilShow < 2) {
            alert("Cannot reschedule. Show time is less than 2 hours away.");
            showLoader(false);
            return;
        }

        // 4. Fetch movie details
        const movie = await fetchMovieById(movieId);

        // 5. Store reschedule data in sessionStorage
        const rescheduleData = {
            isRescheduling: true,
            originalBookingId: bookingId,
            originalShowId: showId,
            originalSeats: originalSeats,
            maxSeats: originalSeats.length,
            movieId: movieId,
            movieTitle: movieTitle,
            showDate: showDate,
            showTime: showTime
        };

        sessionStorage.setItem('rescheduleData', JSON.stringify(rescheduleData));

        // 6. Set appState
        appState.currentMovie = movie;
        appState.isRescheduling = true;
        appState.originalBookingId = bookingId;
        appState.originalSeats = originalSeats;
        appState.maxSeats = originalSeats.length;
        appState.selectedDate = showDate;
        appState.selectedTime = showTime;
        appState.currentShowId = showId;

        // 7. Navigate to seat selection page
        renderDateSelector();
        renderShowtimeSelector(showDate);

        // Load the show and render seat map
        const showData = await getOrCreateMockShow(showId, movieId, movieTitle, showDate, showTime);
        appState.currentShowData = showData;
        appState.pricePerSeat = showData.pricePerSeat || 12.50;

        renderSeatMap(showData.bookedSeats);
        updateBookingSummary();

        showPage('page-seat-selection');

    } catch (error) {
        console.error("Reschedule error:", error);
        alert("Error starting reschedule: " + error.message);
    }

    showLoader(false);
}

async function handleLogin(e) {
    e.preventDefault();
    const email = loginForm['login-email'].value;
    const password = loginForm['login-password'].value;
    showLoader(true);

    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const userId = userCredential.user.uid;

        // Check if user profile exists, if not create one
        const userDocRef = doc(db, "users", userId);
        const userDocSnap = await getDoc(userDocRef);

        if (!userDocSnap.exists()) {
            // Create profile for existing user (backward compatibility)
            const numericUserId = await generateUniqueUserId();
            await setDoc(userDocRef, {
                uid: userId,
                email: email,
                numericUserId: numericUserId,
                createdAt: serverTimestamp()
            });
            alert(`Your User ID is: ${numericUserId}\n\nSave this ID to receive ticket transfers.`);
        } else {
            // Check if existing user has numeric ID
            const userData = userDocSnap.data();
            if (!userData.numericUserId) {
                const numericUserId = await generateUniqueUserId();
                await updateDoc(userDocRef, {
                    numericUserId: numericUserId
                });
                alert(`Your User ID is: ${numericUserId}\n\nSave this ID to receive ticket transfers.`);
            }
        }

        console.log("User logged in:", userId);
        loginForm.reset();
        loadHomePage();
    } catch (error) {
        console.error("Login error:", error);
        alert("Login Failed: " + error.message);
    } finally {
        showLoader(false);
    }
}


async function handleSignup(e) {
    e.preventDefault();
    const email = signupForm['signup-email'].value;
    const password = signupForm['signup-password'].value;
    showLoader(true);

    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const userId = userCredential.user.uid;

        // Generate a unique 8-digit user ID
        const numericUserId = await generateUniqueUserId();

        // Create user profile in Firestore
        await setDoc(doc(db, "users", userId), {
            uid: userId,
            email: email,
            numericUserId: numericUserId,
            createdAt: serverTimestamp()
        });

        console.log("User signed up with ID:", numericUserId);
        alert(`Welcome! Your User ID is: ${numericUserId}\n\nSave this ID to receive ticket transfers.`);

        signupForm.reset();
        loadHomePage();
    } catch (error) {
        console.error("Signup error:", error);
        alert("Signup Failed: " + error.message);
    } finally {
        showLoader(false);
    }
}

function handleLogout() {
    signOut(auth)
        .then(() => {
            console.log("User logged out.");
            showPage('page-home'); // Go to home
        })
        .catch((error) => {
            console.error("Logout error:", error);
        });
}

document.addEventListener('DOMContentLoaded', () => {

    let initialAuthCheckDone = false;

    // Auth state listener
    onAuthStateChanged(auth, (user) => {
        if (user) {
            console.log("Auth state changed: Logged in");
            currentUser = user;
            updateAuthUI(true);

            // Only redirect if coming from auth page or first load from protected page
            if (!initialAuthCheckDone) {
                const currentPage = document.querySelector('.active-page')?.id;
                if (currentPage === 'page-auth' || !currentPage) {
                    loadHomePage();
                }
            }
        } else {
            console.log("Auth state changed: Logged out");
            currentUser = null;
            updateAuthUI(false);

            // If user was on a protected page, send to home
            if (!initialAuthCheckDone) {
                const currentPage = document.querySelector('.active-page')?.id;
                const protectedPages = ['page-my-tickets', 'page-seat-selection', 'page-payment'];
                if (protectedPages.includes(currentPage)) {
                    loadHomePage();
                }
            }
        }

        // Load home page only on first auth check
        if (!initialAuthCheckDone) {
            initialAuthCheckDone = true;
            loadHomePage();
        }
    });

    // Nav Listeners
    navHome.addEventListener('click', (e) => { e.preventDefault(); loadHomePage(); });
    navMyTickets.addEventListener('click', (e) => { e.preventDefault(); loadMyTickets(); });
    navLogin.addEventListener('click', (e) => { e.preventDefault(); showPage('page-auth'); });
    navLogout.addEventListener('click', handleLogout);
    backToHomeBtn.addEventListener('click', loadHomePage);
    backToSeatsBtn.addEventListener('click', () => showPage('page-seat-selection'));

    // Form Listeners
    searchForm.addEventListener('submit', handleSearch);
    loginForm.addEventListener('submit', handleLogin);
    signupForm.addEventListener('submit', handleSignup);
    paymentForm.addEventListener('submit', handlePaymentSubmit);

    proceedToPaymentBtn.addEventListener('click', () => {
        if (appState.isRescheduling) {
            // Reschedule mode - confirm directly without payment
            handleRescheduleConfirm();
        } else {
            // Normal booking - go to payment page
            showPage('page-payment');
        }
    });


    // Auth Page Toggles
    showSignupLink.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.style.display = 'none';
        signupForm.style.display = 'block';
    });
    showLoginLink.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.style.display = 'block';
        signupForm.style.display = 'none';
    });

    // Event Delegation for dynamic content
    movieGrid.addEventListener('click', handleMovieCardClick);
    seatMapContainer.addEventListener('click', handleSeatClick);
    myBookingsList.addEventListener('click', (e) => {
        if (e.target.closest('.cancel-btn')) {
            handleCancelBooking(e);
        } else if (e.target.closest('.reschedule-btn')) {
            handleRescheduleClick(e);
        } else if (e.target.closest('.transfer-btn')) {
            handleTransferClick(e);
        } else if (e.target.closest('.qr-btn')) {
            handleViewQRCode(e);
        }
    });
    // Trailer Modal listeners
    // Use history.back() to close so it syncs with browser history
    closeTrailerModalBtn.addEventListener('click', () => history.back());
    trailerModal.addEventListener('click', (e) => {
        if (e.target === trailerModal) {
            history.back();
        }
    });

    // Handle browser Back button
    window.addEventListener('popstate', (event) => {
        // If we are navigating back from the trailer state (or any state change),
        // we should ensure the modal is closed if it's currently open.
        // Simple check: always try to close it.
        closeTrailerModal();
    });
});

/**
 * Opens the trailer modal and plays the video
 * @param {string} videoKey - YouTube video ID
 */
function openTrailerModal(videoKey) {
    if (!videoKey) return;

    // Push new state so Back button works
    history.pushState({ modal: 'trailer' }, '', '#trailer');

    const embedUrl = `https://www.youtube.com/embed/${videoKey}?autoplay=1`;
    const watchUrl = `https://www.youtube.com/watch?v=${videoKey}`;

    trailerPlayerContainer.innerHTML = `
        <iframe src="${embedUrl}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        <a href="${watchUrl}" target="_blank" class="trailer-fallback-link">
            Watch on YouTube <svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16" style="vertical-align: middle; margin-left: 4px;"><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0M4.5 7.5a.5.5 0 0 0 0 1h5.793l-2.147 2.146a.5.5 0 0 0 .708.708l3-3a.5.5 0 0 0 0-.708l-3-3a.5.5 0 1 0-.708.708L10.293 7.5z"/></svg>
        </a>
    `;

    trailerModal.style.display = 'flex';
}