// ==========================================
// SMART CANTEEN PORTAL - MAIN APPLICATION JS
// (REST API Version — all data via fetch())
// ==========================================

// --- Application State Manager ---
const STATE = {
  user: {
    name: '',
    username: '',
    role: '',   // "student" or "staff"
    email: '',
    isLogged: false
  },
  preferences: {
    dietary: 'all',
    allergens: [],        // "nuts", "dairy", "gluten", "soy"
    notifications: {
      publish: true,
      favourite: true
    }
  },
  combos: [],             // cached after fetch from /api/combos
  cart: [],               // current cart items
  currentLoginType: 'student',
  activeWeeklyDay: 'Monday',
  activeDietaryFilter: 'all'
};

// ==========================================
// HELPER: Get current weekday name
// ==========================================

function getCurrentDayName() {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const today = days[new Date().getDay()];
  // Default to Monday on weekends
  if (today === 'Saturday' || today === 'Sunday') return 'Monday';
  return today;
}

// ==========================================
// HELPER: Centralised fetch wrapper
// ==========================================

async function apiFetch(url, options = {}) {
  const defaults = {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }
  };

  const merged = {
    ...defaults,
    ...options,
    headers: { ...defaults.headers, ...(options.headers || {}) }
  };

  // Don't set Content-Type for GET/HEAD (no body)
  if (!options.method || options.method === 'GET' || options.method === 'HEAD') {
    delete merged.headers['Content-Type'];
  }

  const response = await fetch(url, merged);

  // Global 401 guard — redirect to login
  if (response.status === 401) {
    STATE.user.isLogged = false;
    hideAppNavbar();
    window.location.hash = '#login';
    throw new Error('Session expired. Please log in again.');
  }

  return response;
}

// ==========================================
// 1. LIFECYCLE & INITIALIZATION
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
  initRouting();
  setupEventListeners();

  // Attempt to restore session from server cookie
  try {
    const res = await apiFetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      STATE.user = { ...data.user, isLogged: true };
      showAppNavbar();
      updateNavbarUserInfo();
      if (STATE.user.role === 'staff') {
        document.getElementById('nav-staff').style.display = 'block';
        document.getElementById('nav-weekly').style.display = 'none';
        document.getElementById('nav-preorder').style.display = 'none';
        document.getElementById('nav-profile').style.display = 'none';
      } else {
        document.getElementById('nav-staff').style.display = 'none';
        document.getElementById('nav-weekly').style.display = 'block';
        document.getElementById('nav-preorder').style.display = 'block';
        document.getElementById('nav-profile').style.display = 'block';
      }
      navigateToHash(window.location.hash || '#dashboard');
    } else {
      hideAppNavbar();
      navigateToHash('#login');
    }
  } catch {
    // No valid session — show login
    hideAppNavbar();
    navigateToHash('#login');
  }
});

// ==========================================
// 2. SPA ROUTING CONTROLLER
// ==========================================

function initRouting() {
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash || '#dashboard';

    // Auth Guard
    if (!STATE.user.isLogged && hash !== '#login') {
      window.location.hash = '#login';
      return;
    }

    if (STATE.user.isLogged && hash === '#login') {
      window.location.hash = '#dashboard';
      return;
    }

    // Guard Staff Section
    if (hash === '#staff' && STATE.user.role !== 'staff') {
      window.location.hash = '#dashboard';
      return;
    }

    navigateToHash(hash);
  });
}

function navigateToHash(hash) {
  // Hide all views
  const views = document.querySelectorAll('.view');
  views.forEach(view => view.classList.remove('active'));

  // Deactivate all navigation items
  const navItems = document.querySelectorAll('.nav-links li');
  navItems.forEach(item => item.classList.remove('active'));

  // Activate matching view
  let targetViewId = 'view-dashboard';
  let activeNavId = 'nav-dashboard';

  switch (hash) {
    case '#login':
      targetViewId = 'view-login';
      activeNavId = '';
      break;
    case '#weekly':
      targetViewId = 'view-weekly';
      activeNavId = 'nav-weekly';
      break;
    case '#preorder':
      targetViewId = 'view-preorder';
      activeNavId = 'nav-preorder';
      break;

    case '#profile':
      targetViewId = 'view-profile';
      activeNavId = 'nav-profile';
      break;
    case '#staff':
      targetViewId = 'view-staff';
      activeNavId = 'nav-staff';
      break;
    case '#dashboard':
    default:
      targetViewId = 'view-dashboard';
      activeNavId = 'nav-dashboard';
      break;
  }

  const targetView = document.getElementById(targetViewId);
  if (targetView) targetView.classList.add('active');

  if (activeNavId) {
    const targetNav = document.getElementById(activeNavId);
    if (targetNav) targetNav.classList.add('active');
  }

  // Scroll to top of view
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Trigger view-specific render logic
  onViewChange(hash);
}

function onViewChange(hash) {
  if (hash === '#dashboard' || hash === '#dashboard-search') {
    // Apply defaults from user preferences
    STATE.activeDietaryFilter = STATE.preferences.dietary;
    updateFilterButtons();
    renderTodayMenu();
    renderPreordersList();
    renderCart();
    renderAllergenBanner();
    renderTopRatedDishes();
    renderRecentReviews();
  } else if (hash === '#weekly') {
    renderWeeklyMenu(STATE.activeWeeklyDay);
  } else if (hash === '#preorder') {
    renderCombos();
  } else if (hash === '#profile') {
    initProfile();
  } else if (hash === '#staff') {
    updateStaffStats();
    renderStaffMenuTable();
    renderStaffOrders();
  }
}

// ==========================================
// 3. EVENT LISTENERS
// ==========================================

function setupEventListeners() {
  // Logout handler
  document.getElementById('logout-btn').addEventListener('click', handleLogout);

  // Close toast handler
  document.getElementById('notification-close-btn').addEventListener('click', () => {
    document.getElementById('meal-notification').classList.remove('show');
  });

  // Smooth hash navigation
  document.querySelectorAll('.nav-links a, #logo-btn').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetHash = link.getAttribute('href');
      window.location.hash = targetHash;
    });
  });
}

// ==========================================
// 4. AUTHENTICATION & LOGIN LOGIC
// ==========================================

function switchLoginType(type) {
  STATE.currentLoginType = type;

  const studentBtn = document.getElementById('tab-student');
  const staffBtn = document.getElementById('tab-staff');
  const usernameLabel = document.getElementById('username-label');
  const usernameInput = document.getElementById('login-username');

  if (type === 'student') {
    studentBtn.classList.add('active');
    staffBtn.classList.remove('active');
    usernameLabel.textContent = 'Student ID / Email';
    usernameInput.placeholder = 'e.g., STU12345';
  } else {
    studentBtn.classList.remove('active');
    staffBtn.classList.add('active');
    usernameLabel.textContent = 'Staff Username';
    usernameInput.placeholder = 'e.g., admin_canteen';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      triggerNotification('Login Failed', err.message || 'Invalid credentials. Please try again.');
      return;
    }

    const data = await res.json();

    // Populate state with server-returned user
    STATE.user = { ...data.user, isLogged: true };

    // Update Navbar details
    showAppNavbar();
    updateNavbarUserInfo();

    // Show staff link only for staff
    const staffNav = document.getElementById('nav-staff');
    if (STATE.user.role === 'staff') {
      staffNav.style.display = 'block';
      document.getElementById('nav-weekly').style.display = 'none';
      document.getElementById('nav-preorder').style.display = 'none';
      document.getElementById('nav-profile').style.display = 'none';
      window.location.hash = '#staff';
    } else {
      staffNav.style.display = 'none';
      document.getElementById('nav-weekly').style.display = 'block';
      document.getElementById('nav-preorder').style.display = 'block';
      document.getElementById('nav-profile').style.display = 'block';
      window.location.hash = '#dashboard';
    }

    // Clear inputs
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
  } catch (error) {
    triggerNotification('Error', error.message || 'Unable to connect to the server.');
  }
}

async function handleLogout() {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Even if logout request fails, clear client state
  }

  STATE.user = { name: '', username: '', role: '', email: '', isLogged: false };
  hideAppNavbar();
  window.location.hash = '#login';
}

function showAppNavbar() {
  document.getElementById('app-navbar').style.display = 'flex';
}

function hideAppNavbar() {
  document.getElementById('app-navbar').style.display = 'none';
}

function updateNavbarUserInfo() {
  const badge = document.getElementById('nav-user-badge');
  badge.textContent = STATE.user.role === 'staff' ? 'Staff Manager' : STATE.user.name;
  if (STATE.user.role === 'staff') {
    badge.classList.add('staff-badge');
  } else {
    badge.classList.remove('staff-badge');
  }
}

// ==========================================
// 5. DASHBOARD & SPECIFIC MENU RENDER
// ==========================================

function setDietaryFilter(filter, button) {
  STATE.activeDietaryFilter = filter;

  const buttons = document.querySelectorAll('.filter-btn');
  buttons.forEach(btn => btn.classList.remove('active'));
  button.classList.add('active');

  renderTodayMenu();
}

function updateFilterButtons() {
  const buttons = document.querySelectorAll('.filter-btn');
  buttons.forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick').includes(`'${STATE.activeDietaryFilter}'`)) {
      btn.classList.add('active');
    }
  });
}

function renderAllergenBanner() {
  const banner = document.getElementById('allergen-warning-banner');
  const listSpan = document.getElementById('active-allergen-list');

  if (STATE.user.role === 'student' && STATE.preferences.allergens.length > 0) {
    banner.style.display = 'block';
    listSpan.textContent = STATE.preferences.allergens.map(a => a.toUpperCase()).join(', ');
  } else {
    banner.style.display = 'none';
  }
}

async function renderTodayMenu() {
  const container = document.getElementById('today-menu-container');
  container.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:var(--text-muted);">Loading today\'s menu…</p>';

  const todayName = getCurrentDayName();

  try {
    const res = await apiFetch(`/api/menu?day=${encodeURIComponent(todayName)}`);
    if (!res.ok) throw new Error('Failed to load menu');

    const todayDishes = await res.json();
    const searchQuery = document.getElementById('dashboard-search').value.toLowerCase();

    const filtered = todayDishes.filter(dish => {
      // Dietary Filter
      if (STATE.activeDietaryFilter !== 'all' && dish.dietary !== STATE.activeDietaryFilter) {
        return false;
      }
      // Search Query
      if (searchQuery) {
        const matchName = dish.name.toLowerCase().includes(searchQuery);
        const matchDesc = dish.description.toLowerCase().includes(searchQuery);
        const matchAllergens = dish.allergens.some(a => a.toLowerCase().includes(searchQuery));
        return matchName || matchDesc || matchAllergens;
      }
      return true;
    });

    container.innerHTML = '';

    if (filtered.length === 0) {
      container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 40px 0; font-style: italic;">No dishes match your active filters/search query today.</p>`;
      return;
    }

    filtered.forEach(dish => {
      const card = createDishCard(dish);
      container.appendChild(card);
    });
  } catch (error) {
    container.innerHTML = '';
    triggerNotification('Error', error.message || 'Could not load today\'s menu.');
  }
}

function createDishCard(dish) {
  const card = document.createElement('div');
  card.className = 'card glass';

  // Check if dish contains user's preferred allergens
  const containsAllergen = STATE.user.role === 'student' && dish.allergens.some(a => STATE.preferences.allergens.includes(a));

  // Render dietary badge class
  let dietClass = 'veg';
  if (dish.dietary === 'nonveg') dietClass = 'nonveg';
  if (dish.dietary === 'vegan') dietClass = 'vegan';

  // Render allergen elements
  let allergensHtml = '';
  if (dish.allergens && dish.allergens.length > 0) {
    allergensHtml = `
      <div class="allergen-tags">
        ${dish.allergens.map(a => {
          const isWarning = STATE.user.role === 'student' && STATE.preferences.allergens.includes(a);
          return `<span class="allergen-tag ${isWarning ? 'allergen-warning' : ''}">${a.toUpperCase()}</span>`;
        }).join('')}
      </div>
    `;
  }

  // Rating Stars
  let ratingHtml = '';
  if (dish.rating && dish.rating > 0) {
    const fullStars = Math.floor(dish.rating);
    const starsHtml = '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars);
    ratingHtml = `
      <div class="rating-row">
        <span class="stars">${starsHtml}</span>
        <span style="color: var(--text-muted);">(${dish.rating.toFixed(1)})</span>
      </div>
    `;
  } else {
    ratingHtml = `
      <div class="rating-row" style="margin-bottom: 10px;">
        <span style="font-size: 0.8rem; color: var(--text-muted); font-style: italic;">No reviews yet</span>
      </div>
    `;
  }

  card.innerHTML = `
    <div class="card-img-wrapper">
      <span class="badge ${dietClass}">${dish.dietary === 'veg' ? 'Veg' : dish.dietary === 'vegan' ? 'Vegan' : 'Non-Veg'}</span>
      <span class="badge-calories">${dish.calories} kcal</span>
      <span class="badge-price">₹${dish.price.toFixed(2)}</span>
      <img src="${dish.image || 'assets/default_dish.png'}" alt="${dish.name}">
    </div>
    <div class="card-info">
      <h3 class="card-title">
        <span>${dish.name}</span>
        ${containsAllergen ? `<span style="color: var(--accent-red); font-size: 1.1rem; cursor: help;" title="Contains your selected allergens!">⚠️</span>` : ''}
      </h3>
      <p class="card-desc">${dish.description}</p>
      
      ${ratingHtml}

      ${allergensHtml}

      ${containsAllergen ? `
        <div style="background: #fef2f2; color: #991b1b; font-size: 0.75rem; font-weight: 600; padding: 8px 12px; border-radius: var(--border-radius-sm); border: 1px solid rgba(239, 68, 68, 0.2); margin-bottom: 15px;">
          ⚠️ Warning: Contains ${dish.allergens.filter(a => STATE.preferences.allergens.includes(a)).join(', ').toUpperCase()}!
        </div>
      ` : ''}

      <div class="card-footer">
        <button class="btn btn-secondary" onclick="openReviewsModal('${dish.id}', '${dish.name.replace(/'/g, "\\'")}')" style="flex: 1; justify-content: center; font-size: 0.85rem;">Reviews</button>
        <button class="btn" onclick="addToCart('${dish.id}', '${dish.name.replace(/'/g, "\\'")}', ${dish.price})" style="flex: 1; justify-content: center;">Order</button>
      </div>
    </div>
  `;

  return card;
}

// ==========================================
// 6. WEEKLY MENU CONTROLLER
// ==========================================

function switchWeeklyDay(day, button) {
  STATE.activeWeeklyDay = day;

  const tabs = document.querySelectorAll('.weekly-tab');
  tabs.forEach(tab => tab.classList.remove('active'));
  button.classList.add('active');

  renderWeeklyMenu(day);
}

async function renderWeeklyMenu(day) {
  const container = document.getElementById('weekly-menu-container');
  container.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:var(--text-muted);">Loading menu…</p>';

  try {
    const res = await apiFetch(`/api/menu?day=${encodeURIComponent(day)}`);
    if (!res.ok) throw new Error('Failed to load menu');

    const dayDishes = await res.json();
    container.innerHTML = '';

    if (dayDishes.length === 0) {
      container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 40px; font-style: italic;">No dishes defined for ${day} yet.</p>`;
      return;
    }

    dayDishes.forEach(dish => {
      const card = createDishCard(dish);
      container.appendChild(card);
    });
  } catch (error) {
    container.innerHTML = '';
    triggerNotification('Error', error.message || `Could not load ${day}'s menu.`);
  }
}

// ==========================================
// 7. COMBO PRE-ORDERS CONTROLLER
// ==========================================

async function renderCombos() {
  const container = document.getElementById('combos-container');
  container.innerHTML = '<p style="text-align:center; color:var(--text-muted);">Loading combos…</p>';

  try {
    const res = await apiFetch('/api/combos');
    if (!res.ok) throw new Error('Failed to load combos');

    const combos = await res.json();
    STATE.combos = combos; // Cache for combo orders
    container.innerHTML = '';

    combos.forEach(combo => {
      const card = document.createElement('div');
      card.className = 'combo-card glass';

      card.innerHTML = `
        <div class="combo-header">
          <span class="combo-badge">${combo.badge}</span>
          <span class="combo-price">₹${combo.price.toFixed(2)}</span>
        </div>
        <h3 class="combo-title">${combo.name}</h3>
        <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.4;">${combo.description}</p>
        
        <ul class="combo-items">
          ${combo.items.map(item => `<li>${item}</li>`).join('')}
        </ul>

        <div class="combo-preorder-form">
          <div class="form-group" style="margin-bottom: 12px;">
            <label style="font-size: 0.75rem;">Select Pick-up Time (Today)</label>
            <select id="time-${combo.id}">
              <option value="12:00 PM">12:00 PM (Lunch Slot 1)</option>
              <option value="12:30 PM">12:30 PM (Lunch Slot 2)</option>
              <option value="1:00 PM">1:00 PM (Lunch Slot 3)</option>
              <option value="1:30 PM">1:30 PM (Lunch Slot 4)</option>
              <option value="5:30 PM">5:30 PM (Dinner Slot 1)</option>
              <option value="6:00 PM">6:00 PM (Dinner Slot 2)</option>
            </select>
          </div>
          <button class="btn" style="width:100%; justify-content:center;" onclick="submitComboOrder('${combo.id}')">Pre-Order Combo</button>
        </div>
      `;

      container.appendChild(card);
    });
  } catch (error) {
    container.innerHTML = '';
    triggerNotification('Error', error.message || 'Could not load combo deals.');
  }
}

// --- Cart Logic ---
function addToCart(dishId, name, price) {
  STATE.cart.push({ dishId, name, price });
  triggerNotification('Added to Cart', `"${name}" has been added to your cart.`);
  renderCart();
}

function renderCart() {
  const container = document.getElementById('cart-container');
  const totalEl = document.getElementById('cart-total');
  const placeBtn = document.getElementById('place-order-btn');

  if (STATE.cart.length === 0) {
    container.innerHTML = `<p style="font-size: 0.85rem; color: var(--text-muted); font-style: italic;">Your cart is empty.</p>`;
    totalEl.style.display = 'none';
    placeBtn.style.display = 'none';
    return;
  }

  const total = STATE.cart.reduce((sum, item) => sum + item.price, 0);
  
  container.innerHTML = STATE.cart.map((item, index) => `
    <div style="display: flex; justify-content: space-between; margin-bottom: 5px; font-size: 0.9rem;">
      <span>${item.name}</span>
      <span>₹${item.price.toFixed(2)}</span>
      <button class="btn btn-secondary" style="padding: 2px 5px; font-size: 0.7rem;" onclick="removeFromCart(${index})">X</button>
    </div>
  `).join('');

  totalEl.textContent = `Total: ₹${total.toFixed(2)}`;
  totalEl.style.display = 'block';
  placeBtn.style.display = 'block';
}

function removeFromCart(index) {
  STATE.cart.splice(index, 1);
  renderCart();
}

async function placeCartOrder() {
  if (STATE.cart.length === 0) return;
  const time = prompt('Enter pickup time (e.g. 12:30 PM, 1:00 PM, or Now):', 'Now');
  if (!time) return;

  try {
    for (const item of STATE.cart) {
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          item_type: 'Single Dish',
          item_name: item.name,
          price: item.price,
          pickup_time: time
        })
      });
      if (!res.ok) throw new Error('Failed to place order for ' + item.name);
    }
    STATE.cart = [];
    renderCart();
    triggerNotification('Order Confirmed!', `Your order has been placed for pickup at ${time}.`);
    renderPreordersList();
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not place order.');
  }
}

async function submitComboOrder(comboId) {
  const combo = STATE.combos.find(c => String(c.id) === String(comboId));
  if (!combo) {
    triggerNotification('Error', 'Combo not found. Please refresh and try again.');
    return;
  }

  const timeSelect = document.getElementById(`time-${comboId}`);
  const pickupTime = timeSelect.value;

  try {
    const res = await apiFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        item_type: 'Special Combo',
        item_name: combo.name,
        price: combo.price,
        pickup_time: pickupTime
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to place combo order');
    }

    triggerNotification('Combo Booked!', `Your Combo "${combo.name}" has been pre-ordered. Pickup ready at ${pickupTime}.`);

    // Redirect to dashboard to see active orders
    window.location.hash = '#dashboard';
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not place combo order.');
  }
}

async function renderPreordersList() {
  const container = document.getElementById('preorders-container');

  try {
    const res = await apiFetch('/api/orders');
    if (!res.ok) throw new Error('Failed to load orders');

    const allOrders = await res.json();

    // The backend already filters to only return this student's orders
    const studentOrders = allOrders.filter(o => o.status !== 'Picked Up');

    if (studentOrders.length === 0) {
      container.innerHTML = `<p style="font-size: 0.85rem; color: var(--text-muted); font-style: italic;">No active orders.</p>`;
      return;
    }

    container.innerHTML = `
      <div class="preorders-box" style="margin: 0; background: transparent; border: none; padding: 0;">
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${studentOrders.map(ord => `
            <div class="preorder-mini-item">
              <div>
                <div style="font-weight:600;">${ord.item_name}</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">${ord.item_type} &bull; Pickup: ${ord.pickup_time || 'N/A'}</div>
              </div>
              <div style="font-weight:700; color:var(--primary); display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
                <span>₹${ord.price.toFixed(2)}</span>
                <button onclick="markOrderPickedUp(${ord.id})" style="background:var(--primary); color:white; border:none; padding:4px 8px; border-radius:4px; font-size:0.7rem; cursor:pointer;">Mark Picked Up</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not load your orders.');
  }
}

async function markOrderPickedUp(orderId) {
  try {
    const res = await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'Picked Up' })
    });
    if (!res.ok) throw new Error('Failed to update order status');
    triggerNotification('Success', 'Order marked as picked up!');
    renderPreordersList();
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not update order.');
  }
}

// ==========================================
// 8. TOP RATED DISHES
// ==========================================

async function renderTopRatedDishes() {
  try {
    const res = await apiFetch('/api/menu');
    if (!res.ok) throw new Error('Failed to load menu');
    
    let allDishes = await res.json();
    
    // Sort by rating descending and take top 3
    const topDishes = allDishes.sort((a, b) => b.rating - a.rating).slice(0, 3);
    
    const container = document.getElementById('top-rated-container');
    container.innerHTML = '';
    
    topDishes.forEach(dish => {
      const el = document.createElement('div');
      el.className = 'preorder-mini-item';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.gap = '10px';
      
      el.innerHTML = `
        <img src="${dish.image || 'assets/default_dish.png'}" alt="${dish.name}" style="width: 40px; height: 40px; border-radius: 8px; object-fit: cover;">
        <div style="flex: 1;">
          <div style="font-weight:600; font-size: 0.9rem;">${dish.name}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">★ ${dish.rating}/5 Rating</div>
        </div>
      `;
      container.appendChild(el);
    });
  } catch (error) {
    console.error('Error rendering top dishes:', error);
  }
}

// ==========================================
// 9. PROFILE & PREFERENCES
// ==========================================

async function initProfile() {
  document.getElementById('profile-name').textContent = STATE.user.name;
  document.getElementById('profile-email').textContent = STATE.user.email;
  document.getElementById('profile-avatar').textContent = STATE.user.name.charAt(0);

  try {
    const res = await apiFetch('/api/preferences');
    if (res.ok) {
      const prefs = await res.json();
      STATE.preferences = {
        dietary: prefs.dietary || 'all',
        allergens: prefs.allergens || [],
        notifications: {
          publish: prefs.notify_publish !== undefined ? prefs.notify_publish : true,
          favourite: prefs.notify_favourite !== undefined ? prefs.notify_favourite : true
        }
      };
    }
  } catch {
    // Use existing STATE.preferences as fallback
  }

  // Set dietary radio
  const radios = document.getElementsByName('dietary-preference');
  radios.forEach(radio => {
    if (radio.value === STATE.preferences.dietary) {
      radio.checked = true;
    }
  });

  // Set allergens
  document.getElementById('allergen-nuts').checked = STATE.preferences.allergens.includes('nuts');
  document.getElementById('allergen-dairy').checked = STATE.preferences.allergens.includes('dairy');
  document.getElementById('allergen-gluten').checked = STATE.preferences.allergens.includes('gluten');
  document.getElementById('allergen-soy').checked = STATE.preferences.allergens.includes('soy');

  // Set reminders
  document.getElementById('reminder-publish').checked = STATE.preferences.notifications.publish;
  document.getElementById('reminder-favourite').checked = STATE.preferences.notifications.favourite;
}

async function saveProfilePreferences() {
  // Collect dietary
  const radios = document.getElementsByName('dietary-preference');
  let dietary = 'all';
  radios.forEach(radio => {
    if (radio.checked) {
      dietary = radio.value;
    }
  });

  // Collect allergens
  const allergens = [];
  if (document.getElementById('allergen-nuts').checked) allergens.push('nuts');
  if (document.getElementById('allergen-dairy').checked) allergens.push('dairy');
  if (document.getElementById('allergen-gluten').checked) allergens.push('gluten');
  if (document.getElementById('allergen-soy').checked) allergens.push('soy');

  // Collect reminders
  const notifyPublish = document.getElementById('reminder-publish').checked;
  const notifyFavourite = document.getElementById('reminder-favourite').checked;

  try {
    const res = await apiFetch('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        dietary,
        allergens,
        notify_publish: notifyPublish,
        notify_favourite: notifyFavourite
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to save preferences');
    }

    // Update local state
    STATE.preferences.dietary = dietary;
    STATE.preferences.allergens = allergens;
    STATE.preferences.notifications.publish = notifyPublish;
    STATE.preferences.notifications.favourite = notifyFavourite;

    // Show visual save toast status
    const statusSpan = document.getElementById('profile-save-status');
    statusSpan.style.opacity = '1';
    setTimeout(() => {
      statusSpan.style.opacity = '0';
    }, 2000);
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not save preferences.');
  }
}

// ==========================================
// 10. CANTEEN STAFF CONTROLLER
// ==========================================

async function renderStaffOrders() {
  const container = document.getElementById('staff-orders-container');
  container.innerHTML = '<p style="text-align:center; color:var(--text-muted);">Loading orders…</p>';

  try {
    const res = await apiFetch('/api/orders');
    if (!res.ok) throw new Error('Failed to load orders');

    const orders = await res.json();
    container.innerHTML = '';

    if (orders.length === 0) {
      container.innerHTML = `
        <p style="font-size: 0.85rem; color: var(--text-muted); font-style: italic; text-align: center; margin-top: 30px;">
          No pre-orders placed yet.
        </p>
      `;
      return;
    }

    // Sort by latest order first
    const sorted = [...orders].reverse();

    sorted.forEach(ord => {
      const item = document.createElement('div');
      item.className = 'order-item';

      item.innerHTML = `
        <div class="order-item-header">
          <span style="color: var(--primary);">${ord.student_name} (${ord.student_username})</span>
          <span style="background: var(--primary-light); color: var(--primary); padding: 2px 8px; border-radius: 12px; font-size: 0.75rem;">${ord.status}</span>
        </div>
        <div class="order-item-details">
          <div style="font-weight: 600; font-size: 0.95rem; color: var(--text-main); margin-bottom: 4px;">
            ${ord.item_name} <span style="font-weight: 500; font-size: 0.8rem; color: var(--text-muted);">(${ord.item_type})</span>
          </div>
          <div>Pickup Scheduled: <strong style="color:var(--text-main);">${ord.pickup_time || 'N/A'}</strong></div>
          <div style="display:flex; justify-content:space-between; margin-top:8px; align-items:center;">
            <span>Order Cost: <strong>₹${ord.price.toFixed(2)}</strong></span>
            <button class="btn btn-secondary btn-danger" style="padding: 4px 10px; font-size: 0.75rem;" onclick="cancelOrder('${ord.id}')">Cancel Order</button>
          </div>
        </div>
      `;

      container.appendChild(item);
    });
  } catch (error) {
    container.innerHTML = '';
    triggerNotification('Error', error.message || 'Could not load orders.');
  }
}

async function cancelOrder(orderId) {
  try {
    const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE'
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to cancel order');
    }

    triggerNotification('Order Cancelled', 'The pre-order has been removed from the canteen queue.');
    renderStaffOrders();
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not cancel order.');
  }
}

async function handleStaffAddDish(e) {
  e.preventDefault();

  const name = document.getElementById('staff-dish-name').value.trim();
  const price = parseFloat(document.getElementById('staff-dish-price').value);
  const calories = parseInt(document.getElementById('staff-dish-calories').value);
  const dietary = document.getElementById('staff-dish-dietary').value;
  const day = document.getElementById('staff-dish-day').value;
  const desc = document.getElementById('staff-dish-desc').value.trim();
  const imgUrl = document.getElementById('staff-dish-img').value.trim();

  const allergens = [];
  if (document.getElementById('staff-allergen-nuts').checked) allergens.push('nuts');
  if (document.getElementById('staff-allergen-dairy').checked) allergens.push('dairy');
  if (document.getElementById('staff-allergen-gluten').checked) allergens.push('gluten');
  if (document.getElementById('staff-allergen-soy').checked) allergens.push('soy');

  try {
    const res = await apiFetch('/api/menu', {
      method: 'POST',
      body: JSON.stringify({
        day,
        name,
        price,
        calories,
        dietary,
        allergens,
        description: desc,
        rating: 5.0,
        image: imgUrl || 'assets/default_dish.png'
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to add dish');
    }

    // Reset form
    document.getElementById('staff-add-dish-form').reset();

    triggerNotification('Dish Added!', `"${name}" has been added to the ${day} menu.`);

    // Refresh staff views
    updateStaffStats();
    renderStaffMenuTable();

    // Switch to Menu Management tab to show the new dish
    switchStaffTab('menu');
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not add dish.');
  }
}

// --- Staff Tab Switcher ---
function switchStaffTab(tabName) {
  // Deactivate all tabs and content panels
  document.querySelectorAll('.staff-tab').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.staff-tab-content').forEach(panel => panel.classList.remove('active'));

  // Activate the selected tab button
  const tabBtn = document.getElementById('stab-' + tabName);
  if (tabBtn) tabBtn.classList.add('active');

  // Activate the selected content panel
  const contentPanel = document.getElementById('staff-content-' + tabName);
  if (contentPanel) contentPanel.classList.add('active');

  // Refresh data for the activated tab
  if (tabName === 'menu') {
    renderStaffMenuTable();
  } else if (tabName === 'orders') {
    renderStaffOrders();
  }
}

// --- Staff Stats ---
async function updateStaffStats() {
  try {
    const [menuRes, ordersRes] = await Promise.all([
      apiFetch('/api/menu'),
      apiFetch('/api/orders')
    ]);

    let totalDishes = 0, vegCount = 0, nonvegCount = 0, totalOrders = 0;

    if (menuRes.ok) {
      const menu = await menuRes.json();
      totalDishes = menu.length;
      vegCount = menu.filter(d => d.dietary === 'veg' || d.dietary === 'vegan').length;
      nonvegCount = menu.filter(d => d.dietary === 'nonveg').length;
    }

    if (ordersRes.ok) {
      const orders = await ordersRes.json();
      totalOrders = orders.length;
    }

    document.getElementById('stat-total-dishes').textContent = totalDishes;
    document.getElementById('stat-total-orders').textContent = totalOrders;
    document.getElementById('stat-veg-count').textContent = vegCount;
    document.getElementById('stat-nonveg-count').textContent = nonvegCount;
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not load staff statistics.');
  }
}

// --- Staff Menu Table ---
async function renderStaffMenuTable() {
  const tbody = document.getElementById('staff-menu-tbody');
  const emptyMsg = document.getElementById('staff-menu-empty');
  const searchQuery = (document.getElementById('staff-menu-search').value || '').toLowerCase();
  const dayFilter = document.getElementById('staff-menu-day-filter').value;

  tbody.innerHTML = '';

  try {
    // Build query string — fetch all if dayFilter is 'all', otherwise filter by day
    let url = '/api/menu';
    if (dayFilter && dayFilter !== 'all') {
      url += `?day=${encodeURIComponent(dayFilter)}`;
    }

    const res = await apiFetch(url);
    if (!res.ok) throw new Error('Failed to load menu');

    let dishes = await res.json();

    // Client-side search filter
    if (searchQuery) {
      dishes = dishes.filter(dish => dish.name.toLowerCase().includes(searchQuery));
    }

    if (dishes.length === 0) {
      emptyMsg.style.display = 'block';
      return;
    }
    emptyMsg.style.display = 'none';

    dishes.forEach(dish => {
      const tr = document.createElement('tr');

      // Dietary badge class
      let dietClass = 'veg';
      let dietLabel = 'Veg';
      if (dish.dietary === 'nonveg') { dietClass = 'nonveg'; dietLabel = 'Non-Veg'; }
      if (dish.dietary === 'vegan') { dietClass = 'vegan'; dietLabel = 'Vegan'; }

      tr.innerHTML = `
        <td>
          <div class="staff-dish-name-cell">
            <img src="${dish.image || 'assets/default_dish.png'}" alt="${dish.name}" class="staff-dish-thumb">
            <span>${dish.name}</span>
          </div>
        </td>
        <td>${dish.day}</td>
        <td>₹${dish.price.toFixed(2)}</td>
        <td>${dish.calories} kcal</td>
        <td><span class="staff-dietary-badge ${dietClass}">${dietLabel}</span></td>
        <td>${dish.rating.toFixed(1)} ★</td>
        <td><button class="staff-delete-btn" onclick="deleteDish('${dish.id}')">🗑 Delete</button></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (error) {
    emptyMsg.style.display = 'block';
    triggerNotification('Error', error.message || 'Could not load menu table.');
  }
}

// --- Delete Dish ---
async function deleteDish(dishId) {
  if (!confirm('Are you sure you want to delete this dish from the menu?')) return;

  try {
    const res = await apiFetch(`/api/menu/${encodeURIComponent(dishId)}`, {
      method: 'DELETE'
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to delete dish');
    }

    triggerNotification('Dish Removed', 'The dish has been removed from the menu.');
    updateStaffStats();
    renderStaffMenuTable();
  } catch (error) {
    triggerNotification('Error', error.message || 'Could not delete dish.');
  }
}

async function publishMenuNotification() {
  try {
    await apiFetch('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Canteen Alert',
        message: 'Chef Manager has just published the afternoon specials! Refresh to see the new price reductions.'
      })
    });
    triggerNotification('Sent', 'Notification broadcasted to all active students!');
  } catch (err) {
    triggerNotification('Error', 'Failed to send notification');
  }
}

let lastNotificationTime = Date.now();
setInterval(async () => {
  if (STATE.user && STATE.user.role === 'student' && STATE.preferences && STATE.preferences.notifications && STATE.preferences.notifications.publish) {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        if (data.timestamp && data.timestamp > lastNotificationTime) {
          lastNotificationTime = data.timestamp;
          triggerNotification(data.title, data.message);
        }
      }
    } catch (e) {
      // ignore network errors on polling
    }
  }
}, 5000);

// ==========================================
// 11. TOAST / NOTIFICATION SIMULATOR
// ==========================================

function triggerNotification(title, message) {
  // Check student notifications preference
  if (STATE.user && STATE.user.role === 'student' && STATE.preferences && STATE.preferences.notifications) {
    if (!STATE.preferences.notifications.publish) return; // User disabled notifications
  }

  const toast = document.getElementById('meal-notification');
  const tTitle = document.getElementById('notification-title');
  const tMsg = document.getElementById('notification-msg');

  tTitle.textContent = title;
  tMsg.textContent = message;

  toast.classList.add('show');

  // Auto hide after 6 seconds
  setTimeout(() => {
    toast.classList.remove('show');
  }, 6000);
}

function filterTodayDishes() {
  renderTodayMenu();
}

// ==========================================
// 12. REVIEWS CONTROLLER
// ==========================================

async function openReviewsModal(dishId, dishName) {
  const modal = document.getElementById('reviews-modal');
  const title = document.getElementById('reviews-dish-name');
  const list = document.getElementById('reviews-list');
  const dishIdInput = document.getElementById('review-dish-id');

  title.textContent = `${dishName} Reviews`;
  dishIdInput.value = dishId;
  list.innerHTML = '<p style="text-align: center; color: var(--text-muted);">Loading reviews...</p>';
  modal.style.display = 'flex';

  try {
    const res = await apiFetch(`/api/menu/${dishId}/reviews`);
    if (!res.ok) throw new Error('Failed to fetch reviews');
    const reviews = await res.json();

    list.innerHTML = '';
    if (reviews.length === 0) {
      list.innerHTML = '<p style="text-align: center; color: var(--text-muted); font-style: italic;">No reviews yet. Be the first!</p>';
    } else {
      reviews.forEach(r => {
        const fullStars = Math.floor(r.rating);
        const starsHtml = '<span style="color:var(--accent-yellow);">' + '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars) + '</span>';
        const date = new Date(r.created_at).toLocaleDateString();
        const deleteBtnHtml = STATE.user.role === 'staff' ? `<button onclick="deleteReview('${r.id}', '${r.dish_id}', event)" style="margin-left: 10px; background: none; border: none; color: var(--accent-red); cursor: pointer; font-size: 0.8rem; font-weight: bold;">[Delete]</button>` : '';

        list.innerHTML += `
          <div style="background: var(--bg); padding: 12px; border-radius: 8px; border: 1px solid var(--border);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;">
              <span style="font-weight: 600; font-size: 0.9rem;">${r.student_name} ${deleteBtnHtml}</span>
              <span style="font-size: 0.75rem; color: var(--text-muted);">${date}</span>
            </div>
            <div style="margin-bottom: 5px;">${starsHtml}</div>
            ${r.comment ? `<p style="font-size: 0.85rem; color: var(--text);">${r.comment}</p>` : ''}
          </div>
        `;
      });
    }
  } catch (err) {
    list.innerHTML = '<p style="color: var(--accent-red); text-align: center;">Failed to load reviews.</p>';
  }
}

function closeReviewsModal() {
  document.getElementById('reviews-modal').style.display = 'none';
  document.getElementById('review-comment').value = '';
  document.getElementById('review-rating').value = '5';
}

async function submitReview(event) {
  event.preventDefault();
  const dishId = document.getElementById('review-dish-id').value;
  const rating = parseInt(document.getElementById('review-rating').value, 10);
  const comment = document.getElementById('review-comment').value.trim();

  try {
    const res = await apiFetch(`/api/menu/${dishId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment })
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Failed to submit review');
    }

    triggerNotification('Success', 'Review submitted successfully!');
    
    // Refresh modal to show new review
    const dishName = document.getElementById('reviews-dish-name').textContent.replace(' Reviews', '');
    openReviewsModal(dishId, dishName);

    // Refresh dashboard to reflect new ratings
    renderTodayMenu();
    renderTopRatedDishes();
    renderWeeklyMenu(STATE.activeWeeklyDay);
    renderRecentReviews();

  } catch (err) {
    triggerNotification('Error', err.message);
  }
}

async function renderRecentReviews() {
  const container = document.getElementById('recent-reviews-container');
  if (!container) return;

  try {
    const res = await apiFetch('/api/menu/reviews/recent');
    if (!res.ok) throw new Error('Failed to load recent reviews');
    const reviews = await res.json();

    container.innerHTML = '';
    if (reviews.length === 0) {
      container.innerHTML = '<p style="text-align: center; font-size: 0.85rem; color: var(--text-muted); font-style: italic;">No reviews yet.</p>';
      return;
    }

    reviews.forEach(r => {
      const fullStars = Math.floor(r.rating);
      const starsHtml = '<span class="stars">' + '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars) + '</span>';
      const deleteBtnHtml = STATE.user.role === 'staff' ? `<button onclick="deleteReview('${r.id}', null, event)" style="margin-left: 10px; background: none; border: none; color: var(--accent-red); cursor: pointer; font-size: 0.8rem; font-weight: bold;">[Delete]</button>` : '';
      
      container.innerHTML += `
        <div class="review-mini-card">
          <div class="review-header">
            <span class="review-user">${r.student_name} (${r.dish_name}) ${deleteBtnHtml}</span>
            ${starsHtml}
          </div>
          ${r.comment ? `<div class="review-text">"${r.comment}"</div>` : ''}
        </div>
      `;
    });
  } catch (error) {
    container.innerHTML = '<p style="color: var(--accent-red); text-align: center;">Could not load reviews.</p>';
  }
}

async function deleteReview(reviewId, dishId, event) {
  event.stopPropagation();
  if (!confirm('Are you sure you want to delete this review?')) return;
  try {
    const res = await apiFetch(`/api/menu/reviews/${reviewId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete review');
    triggerNotification('Success', 'Review deleted successfully');
    
    renderRecentReviews();
    if (dishId) {
      const dishName = document.getElementById('reviews-dish-name').textContent.replace(' Reviews', '');
      openReviewsModal(dishId, dishName);
    }
    renderTodayMenu();
    renderTopRatedDishes();
    renderWeeklyMenu(STATE.activeWeeklyDay);
  } catch(err) {
    triggerNotification('Error', err.message);
  }
}
