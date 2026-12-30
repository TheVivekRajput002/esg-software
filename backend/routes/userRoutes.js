const express = require('express');
const router = express.Router();
const {
  listUsers,
  createUser,
  getUserById,
  updateUser,
  updateUserStatus,
  updateUserPermissions,
  deleteUser
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.use(protect);

router.get('/', authorize('platform_admin', 'org_admin', 'consultant'), listUsers);
router.post('/', authorize('platform_admin', 'org_admin', 'consultant'), createUser);
router.get('/:id', getUserById);
router.patch('/:id', authorize('platform_admin', 'org_admin', 'consultant'), updateUser);
router.patch('/:id/status', authorize('platform_admin', 'org_admin', 'consultant'), updateUserStatus);
router.patch('/:id/permissions', authorize('platform_admin', 'org_admin', 'consultant'), updateUserPermissions);
router.delete('/:id', authorize('platform_admin', 'org_admin', 'consultant'), deleteUser);

module.exports = router;
