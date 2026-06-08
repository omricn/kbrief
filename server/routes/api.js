// Stub — replaced by Plan 03 (API routes)
const router = require('express').Router();

router.get('/me', (req, res) => {
  res.status(503).json({ error: 'Auth not yet configured — complete Plan 03' });
});

module.exports = router;
