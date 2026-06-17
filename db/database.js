// ==========================================
// DATABASE INITIALIZATION & SEEDING
// ==========================================

const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'smartcanteen.db');

let db;

/**
 * Initialize the database: create tables and seed with default data if empty.
 * Returns the better-sqlite3 database instance.
 */
function initDB() {
  db = new Database(DB_PATH);

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createTables();
  seedData();

  return db;
}

// -------------------------------------------
// TABLE CREATION
// -------------------------------------------

function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'student'
    );

    CREATE TABLE IF NOT EXISTS dishes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day TEXT NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      calories INTEGER,
      dietary TEXT,
      allergens TEXT,
      description TEXT,
      rating REAL DEFAULT 0.0,
      image TEXT
    );

    CREATE TABLE IF NOT EXISTS combos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      description TEXT,
      items TEXT,
      badge TEXT,
      image TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_type TEXT,
      item_name TEXT NOT NULL,
      price REAL NOT NULL,
      pickup_time TEXT,
      date TEXT,
      status TEXT DEFAULT 'Confirmed',
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      option_key TEXT UNIQUE NOT NULL,
      option_name TEXT NOT NULL,
      votes INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      poll_option_key TEXT NOT NULL,
      UNIQUE(user_id)
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      dietary TEXT DEFAULT 'all',
      allergens TEXT DEFAULT '[]',
      notify_publish INTEGER DEFAULT 1,
      notify_favourite INTEGER DEFAULT 1,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dish_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(dish_id) REFERENCES dishes(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
}

// -------------------------------------------
// SEED DATA
// -------------------------------------------

function seedData() {
  seedUsers();
  seedDishes();
  seedCombos();
  seedPolls();
  seedPreferences();
}

function seedUsers() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (count > 0) return;

  const insert = db.prepare(
    'INSERT INTO users (username, password_hash, name, email, role) VALUES (?, ?, ?, ?, ?)'
  );

  const salt = bcrypt.genSaltSync(10);

  const users = [
    {
      username: 'STU12345',
      password: 'student123',
      name: 'S. Smith',
      email: 'stu12345@campus.edu',
      role: 'student'
    },
    {
      username: 'admin_canteen',
      password: 'staff123',
      name: 'Chef Canteen Manager',
      email: 'manager.canteen@campus.edu',
      role: 'staff'
    }
  ];

  const insertMany = db.transaction((userList) => {
    for (const u of userList) {
      const hash = bcrypt.hashSync(u.password, salt);
      insert.run(u.username, hash, u.name, u.email, u.role);
    }
  });

  insertMany(users);
}

function seedDishes() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM dishes').get().cnt;
  if (count > 0) return;

  const insert = db.prepare(
    'INSERT INTO dishes (day, name, price, calories, dietary, allergens, description, rating, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const dishes = [
    // Monday
    {
      day: 'Monday',
      name: 'Paneer Butter Masala',
      price: 100.00,
      calories: 420,
      dietary: 'veg',
      allergens: JSON.stringify(['dairy', 'nuts']),
      description: 'Cottage cheese cubes simmered in a creamy tomato gravy infused with cashew paste.',
      rating: 4.9,
      image: 'assets/paneer_butter_masala.png'
    },
    {
      day: 'Monday',
      name: 'Chicken Tikka Masala',
      price: 120.00,
      calories: 480,
      dietary: 'nonveg',
      allergens: JSON.stringify(['dairy']),
      description: 'Roasted marinated chicken chunks in a spiced creamy tomato curry sauce.',
      rating: 4.7,
      image: 'assets/chicken_tikka_masala.png'
    },
    {
      day: 'Monday',
      name: 'Dal Tadka with Rice',
      price: 60.00,
      calories: 320,
      dietary: 'vegan',
      allergens: JSON.stringify([]),
      description: 'Yellow lentils tempered with cumin, garlic, and chillies, served with steamed basmati rice.',
      rating: 4.6,
      image: 'assets/dal_rice.png'
    },

    // Tuesday
    {
      day: 'Tuesday',
      name: 'Veg Hakka Noodles',
      price: 70.00,
      calories: 380,
      dietary: 'vegan',
      allergens: JSON.stringify(['gluten', 'soy']),
      description: 'Wok-tossed noodles with fresh vegetables, garlic, ginger, and soy sauce.',
      rating: 4.5,
      image: 'assets/veg_noodles.png'
    },
    {
      day: 'Tuesday',
      name: 'Chilli Chicken',
      price: 110.00,
      calories: 440,
      dietary: 'nonveg',
      allergens: JSON.stringify(['soy', 'gluten']),
      description: 'Crispy chicken pieces tossed in a sweet, spicy, and tangy chilli sauce.',
      rating: 4.6,
      image: 'assets/chilli_chicken.png'
    },
    {
      day: 'Tuesday',
      name: 'Masala Dosa',
      price: 50.00,
      calories: 350,
      dietary: 'veg',
      allergens: JSON.stringify(['dairy']),
      description: 'Thin rice crepe stuffed with a spiced potato mash, served with coconut chutney and sambar.',
      rating: 4.8,
      image: 'assets/masala_dosa.png'
    },

    // Wednesday
    {
      day: 'Wednesday',
      name: 'Chole Bhature',
      price: 70.00,
      calories: 580,
      dietary: 'veg',
      allergens: JSON.stringify(['gluten', 'dairy']),
      description: 'Spicy chickpea curry paired with deep-fried leavened sourdough bread.',
      rating: 4.9,
      image: 'assets/chole_bhature.png'
    },
    {
      day: 'Wednesday',
      name: 'Egg Curry with Parotta',
      price: 80.00,
      calories: 490,
      dietary: 'nonveg',
      allergens: JSON.stringify(['gluten']),
      description: 'Spiced egg gravy served with flaky, layered Kerala-style parotta.',
      rating: 4.5,
      image: 'assets/egg_curry_parotta.png'
    },
    {
      day: 'Wednesday',
      name: 'Aloo Gobhi with Roti',
      price: 50.00,
      calories: 290,
      dietary: 'vegan',
      allergens: JSON.stringify(['gluten']),
      description: 'Dry potato and cauliflower curry cooked with cumin and Indian spices, served with soft rotis.',
      rating: 4.4,
      image: 'assets/aloo_gobhi_roti.png'
    },

    // Thursday
    {
      day: 'Thursday',
      name: 'Veg Biryani with Raita',
      price: 80.00,
      calories: 510,
      dietary: 'veg',
      allergens: JSON.stringify(['dairy']),
      description: 'Fragrant basmati rice layered with assorted vegetables, slow-cooked in rich spices, served with raita.',
      rating: 4.7,
      image: 'assets/veg_biryani.png'
    },
    {
      day: 'Thursday',
      name: 'Chicken Dum Biryani',
      price: 110.00,
      calories: 650,
      dietary: 'nonveg',
      allergens: JSON.stringify(['dairy']),
      description: 'Classic Hyderabadi chicken biryani cooked on dum with long-grain basmati rice and aromatic spices.',
      rating: 4.9,
      image: 'assets/chicken_biryani.png'
    },
    {
      day: 'Thursday',
      name: 'Mixed Veg Kurma',
      price: 60.00,
      calories: 280,
      dietary: 'vegan',
      allergens: JSON.stringify([]),
      description: 'Vegetables cooked in a spiced coconut and poppy seed paste gravy.',
      rating: 4.5,
      image: 'assets/veg_kurma.png'
    },

    // Friday
    {
      day: 'Friday',
      name: 'Butter Chicken with Naan',
      price: 130.00,
      calories: 610,
      dietary: 'nonveg',
      allergens: JSON.stringify(['dairy', 'gluten']),
      description: 'Tandoori chicken pieces cooked in a rich, buttery tomato sauce, served with butter naan.',
      rating: 4.9,
      image: 'assets/butter_chicken_naan.png'
    },
    {
      day: 'Friday',
      name: 'Palak Paneer with Roti',
      price: 90.00,
      calories: 410,
      dietary: 'veg',
      allergens: JSON.stringify(['dairy', 'gluten']),
      description: 'Cottage cheese cubes cooked in a smooth, spiced spinach puree, served with soft rotis.',
      rating: 4.7,
      image: 'assets/palak_paneer_roti.png'
    },
    {
      day: 'Friday',
      name: 'Samosa Chaat',
      price: 40.00,
      calories: 320,
      dietary: 'veg',
      allergens: JSON.stringify(['gluten', 'dairy']),
      description: 'Crushed potato samosas topped with spicy chickpea curry, sweetened yogurt, mint, and tamarind chutneys.',
      rating: 4.8,
      image: 'assets/samosa_chaat.png'
    }
  ];

  const insertMany = db.transaction((dishList) => {
    for (const d of dishList) {
      insert.run(d.day, d.name, d.price, d.calories, d.dietary, d.allergens, d.description, d.rating, d.image);
    }
  });

  insertMany(dishes);
}

function seedCombos() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM combos').get().cnt;
  if (count > 0) return;

  const insert = db.prepare(
    'INSERT INTO combos (name, price, description, items, badge, image) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const combos = [
    {
      name: 'Desi Deluxe Combo',
      price: 130.00,
      description: 'Treat yourself to a wholesome North Indian feast.',
      items: JSON.stringify(['Paneer Butter Masala', '2 Butter Naan', 'Sweet Lassi']),
      badge: 'Best Seller',
      image: 'assets/desi_deluxe_combo.png'
    },
    {
      name: 'South Indian Feast',
      price: 80.00,
      description: 'Light, healthy, and authentic flavors of South India.',
      items: JSON.stringify(['Masala Dosa', '2 Idlis', 'Filter Coffee']),
      badge: 'Breakfast Special',
      image: 'assets/south_indian_combo.png'
    },
    {
      name: 'Biryani Feast Combo',
      price: 160.00,
      description: 'Classic dum biryani paired with crisp kebabs and dessert.',
      items: JSON.stringify(['Chicken Dum Biryani', '3 Chicken Kebabs', 'Gulab Jamun']),
      badge: 'Weekend Special',
      image: 'assets/biryani_feast_combo.png'
    }
  ];

  const insertMany = db.transaction((comboList) => {
    for (const c of comboList) {
      insert.run(c.name, c.price, c.description, c.items, c.badge, c.image);
    }
  });

  insertMany(combos);
}

function seedPolls() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM polls').get().cnt;
  if (count > 0) return;

  const insert = db.prepare(
    'INSERT INTO polls (option_key, option_name, votes) VALUES (?, ?, ?)'
  );

  const polls = [
    { option_key: 'paneer_butter_masala', option_name: 'Paneer Butter Masala', votes: 45 },
    { option_key: 'chole_bhature', option_name: 'Chole Bhature', votes: 28 },
    { option_key: 'masala_dosa', option_name: 'Masala Dosa', votes: 52 },
    { option_key: 'chicken_tikka_roll', option_name: 'Chicken Tikka Roll', votes: 36 }
  ];

  const insertMany = db.transaction((pollList) => {
    for (const p of pollList) {
      insert.run(p.option_key, p.option_name, p.votes);
    }
  });

  insertMany(polls);
}

function seedPreferences() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM user_preferences').get().cnt;
  if (count > 0) return;

  // Get student user ID
  const student = db.prepare('SELECT id FROM users WHERE username = ?').get('STU12345');
  if (!student) return;

  db.prepare(
    'INSERT INTO user_preferences (user_id, dietary, allergens, notify_publish, notify_favourite) VALUES (?, ?, ?, ?, ?)'
  ).run(student.id, 'all', JSON.stringify(['nuts']), 1, 1);
}

module.exports = { initDB, db: () => db };
