// Stub — replaced by Plan 03 (MSAL backend auth)
const router = require('express').Router();

router.get('/login', (req, res) => {
  res.status(503).json({ error: 'Auth not yet configured — complete Plan 03' });
});

router.post('/redirect', (req, res) => {
  res.status(503).json({ error: 'Auth not yet configured — complete Plan 03' });
});

router.get('/logout', (req, res) => {
  res.status(503).json({ error: 'Auth not yet configured — complete Plan 03' });
});

module.exports = router;
