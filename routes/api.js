const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://bbduiwbdmdgdvuafyoav.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// 1. Dashboard status (Legit Check)
router.get('/earnings', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.json({ status: "Offline", traffic: "0.00 MB", earnings: "$0.00" });

    const { data: profile } = await supabase.from('profiles').select('balance, device_name').eq('id', userId).single();
    
    // If the user has a device_name saved, they are connected
    const isOnline = profile && profile.device_name && profile.device_name.trim() !== '';
    const balance = profile ? profile.balance || 0 : 0;

    res.json({ 
      status: isOnline ? "Online" : "Offline", 
      traffic: "0.00 MB",
      earnings: `$${balance.toFixed(2)}` 
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch data" });
  }
});

// 2. Admin Sync (Removed the fake 1.5GB for now - will be replaced by App data)
router.get('/sync-earnings', async (req, res) => {
  res.json({ message: "Sync complete. Waiting for App data.", updates: [] });
});

// 3. Ban Route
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