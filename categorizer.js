import { db } from './db.js';

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Shopping',
  'Transportation',
  'Entertainment',
  'Subscriptions',
  'Healthcare',
  'Education',
  'Bills & Utilities',
  'Travel',
  'Uncategorized UPI Payment',
  'Other Expenses',
];

export const ESSENTIAL_CATEGORIES = new Set([
  'Groceries',
  'Healthcare',
  'Education',
  'Bills & Utilities',
  'Transportation',
]);

const BUILTIN_RULES = [
  { keywords: ['swiggy', 'zomato', 'starbucks', 'cafe', 'coffee', 'mcdonald', 'kfc', 'domino', 'pizza', 'burger', 'restaurant', 'dining', 'bakery', 'tea', 'chai'], category: 'Food & Dining' },
  { keywords: ['blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery', 'supermarket', 'fresh', 'vegetables', 'milk', 'dairy'], category: 'Groceries' },
  { keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'mall', 'decathlon', 'croma', 'reliance digital', 'ikea'], category: 'Shopping' },
  { keywords: ['uber', 'ola', 'rapido', 'metro', 'petrol', 'diesel', 'fuel', 'parking', 'toll', 'fastag', 'auto', 'cab'], category: 'Transportation' },
  { keywords: ['bookmyshow', 'pvr', 'inox', 'cinema', 'movie', 'gaming', 'steam', 'playstation', 'concert', 'bowling'], category: 'Entertainment' },
  { keywords: ['netflix', 'spotify', 'hotstar', 'prime video', 'youtube premium', 'icloud', 'notion', 'chatgpt', 'subscription', 'membership', 'gym'], category: 'Subscriptions' },
  { keywords: ['apollo', 'pharmeasy', '1mg', 'hospital', 'clinic', 'doctor', 'pharmacy', 'medical', 'dental', 'lab', 'health'], category: 'Healthcare' },
  { keywords: ['udemy', 'coursera', 'college', 'school', 'tuition', 'books', 'exam', 'course', 'education', 'university'], category: 'Education' },
  { keywords: ['electricity', 'bescom', 'water', 'gas', 'broadband', 'airtel', 'jio', 'vi ', 'recharge', 'bill', 'rent', 'wifi', 'internet', 'emi'], category: 'Bills & Utilities' },
  { keywords: ['indigo', 'air india', 'irctc', 'makemytrip', 'goibibo', 'hotel', 'airbnb', 'flight', 'train', 'bus', 'redbus', 'travel'], category: 'Travel' },
];

export function normalizeMerchantKey(merchant) {
  return String(merchant || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function categorizeTransaction(merchant, type = 'expense', paymentMethod = 'UPI') {
  if (type === 'income') return 'Income';
  if (type === 'refund') return 'Refund';
  if (type === 'reimbursement') return 'Reimbursement';
  if (type === 'transfer') return 'Self Transfer';

  const key = normalizeMerchantKey(merchant);
  if (!key) {
    return paymentMethod === 'UPI' ? 'Uncategorized UPI Payment' : 'Other Expenses';
  }

  // 1. User-learned exact or substring rule takes top priority
  const rules = db.prepare('SELECT merchant_key, category FROM category_rules ORDER BY LENGTH(merchant_key) DESC').all();
  for (const rule of rules) {
    if (key === rule.merchant_key || key.includes(rule.merchant_key) || rule.merchant_key.includes(key)) {
      return rule.category;
    }
  }

  // 2. Built-in merchant keyword rules
  for (const entry of BUILTIN_RULES) {
    for (const kw of entry.keywords) {
      if (key.includes(kw)) {
        return entry.category;
      }
    }
  }

  // 3. Unknown UPI falls back explicitly as requested
  if (String(paymentMethod).toUpperCase().includes('UPI')) {
    return 'Uncategorized UPI Payment';
  }
  return 'Other Expenses';
}

export function learnCategoryRule(merchant, category) {
  const key = normalizeMerchantKey(merchant);
  if (!key || !EXPENSE_CATEGORIES.includes(category)) return false;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO category_rules (merchant_key, category, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(merchant_key) DO UPDATE SET category = excluded.category, updated_at = excluded.updated_at
  `).run(key, category, now);
  return true;
}
