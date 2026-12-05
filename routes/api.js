const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://bbduiwbdmdgdvuafyoav.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// 1. HEARTBEAT ROUTE (Receives real traffic from the app and splits 50/50)
router.post('/heartbeat', async (req, res) => {
  const { email, trafficGB } = req.body;
  
  if (!email) return res.status(400).json({ error: "Email required" });

  try {
    // Find the user
    const { data: profile, error: findError } = await supabase
      .from('profiles')
      .select('id, balance')
      .eq('email', email)
      .single();

    if (findError || !profile) return res.status(404).json({ error: "User not found" });

    // 🧮 THE LEGIT 50/50 MATH
    // Assuming Proxies.sx pays $0.50 per GB for mobile traffic (adjust if needed)
    const RATE_PER_GB = 0.50; 
    
    // The app sends how much it shared. We only want to add *new* traffic.
    // (For this simple version, we will just add the 50% share of whatever it sent).
    const totalEarned = trafficGB * RATE_PER_GB;
    const userShare = totalEarned * 0.50; 
    
    const newBalance = (profile.balance || 0) + userShare;

    // Update the database
    await supabase.from('profiles').update({ 
      balance: newBalance,
      last_seen: new Date().toISOString()
    }).eq('id', profile.id);

    res.json({ success: true, newBalance });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. DASHBOARD STATUS ROUTE
router.get('/earnings', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.json({ status: "Offline", traffic: "0.00 MB", earnings: "$0.00" });

    const { data: profile } = await supabase.from('profiles').select('balance, last_seen').eq('id', userId).single();
    
    // If last seen is less than 2 minutes ago, they are online
    let isOnline = false;
    if (profile && profile.last_seen) {
      const lastSeen = new Date(profile.last_seen).getTime();
      const now = new Date().getTime();
      isOnline = (now - lastSeen) < 120000; // 2 minutes in milliseconds
    }

    const balance = profile ? profile.balance || 0 : 0;

    res.json({ 
      status: isOnline ? "Online" : "Offline", 
      traffic: "0.00 MB", // We can update this later to show total traffic
      earnings: `$${balance.toFixed(2)}` 
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch data" });
  }
});

// 3. WEB ADMIN SYNC ROUTE (Calculates what the admin needs to pay)
router.get('/sync-earnings', async (req, res) => {
  try {
    const { data: users, error } = await supabase.from('profiles').select('*');
    if (error) throw error;

    let totalOwed = 0;
    let updates = [];

    for (const user of users) {
      totalOwed += (user.balance || 0);
      updates.push({ email: user.email, balance: user.balance });
    }

    res.json({ message: "Sync complete. Balances are up to date.", totalOwed, updates });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. BAN ROUTE
router.post('/ban-user', async (req, res) => {
  const { userId, email } = req.body;
  if (!userId || !email) return res.status(400).json({ error: "User ID and Email required" });

  try {
    await supabase.from('banned_emails').insert({ email: email });
    const { error: authError } = await supabase.auth.admin.deleteUser(userId);
    if (authError) throw authError;
    await supabase.from('profiles').delete().eq('id', userId);
    res.json({ message: "User permanently banned." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;