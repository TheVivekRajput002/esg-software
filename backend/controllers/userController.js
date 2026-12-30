const bcrypt = require('bcrypt');
const User = require('../models/User');
const Role = require('../models/Role');
const { logAuditAction } = require('../utils/auditLogger');

// @route   GET /api/v1/users
const listUsers = async (req, res, next) => {
  try {
    const query = {};
    if (req.role !== 'platform_admin' && req.role !== 'consultant') {
      query.organizationId = req.organizationId;
    } else if (req.query.organizationId && req.query.organizationId !== 'all') {
      query.organizationId = req.query.organizationId;
    } else if (req.organizationId) {
      query.organizationId = req.organizationId;
    }

    if (req.query.status && req.query.status !== 'all') {
      query.status = req.query.status;
    }

    const users = await User.find(query)
      .populate('roleId', 'name code permissions description isSystemRole')
      .populate('organizationId', 'name')
      .select('-passwordHash')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
};

// @route   POST /api/v1/users
const createUser = async (req, res, next) => {
  try {
    const { name, email, password, roleCode, roleId, organizationId, title, department } = req.body;

    if (!name || !email || !password || (!roleCode && !roleId)) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, password, and role are required'
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email is already registered' });
    }

    let role = null;
    if (roleId) {
      role = await Role.findById(roleId);
    }
    if (!role && roleCode) {
      role = await Role.findOne({
        code: roleCode,
        $or: [{ organizationId: null }, { organizationId: req.organizationId }]
      });
    }

    if (!role) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }

    const targetOrgId =
      req.role === 'platform_admin' || req.role === 'consultant'
        ? (organizationId || req.organizationId)
        : req.organizationId;

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      organizationId: targetOrgId || null,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      roleId: role._id,
      title: title || '',
      department: department || '',
      status: 'active'
    });

    const populated = await User.findById(user._id)
      .populate('roleId', 'name code permissions description isSystemRole')
      .select('-passwordHash');

    await logAuditAction({
      organizationId: targetOrgId || req.organizationId,
      actorId: req.user._id,
      resourceType: 'User',
      resourceId: user._id,
      action: 'CREATE',
      newValue: { email: user.email, role: role.code },
      reason: `User account created for ${user.name}`
    });

    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    next(error);
  }
};

// @route   GET /api/v1/users/:id
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .populate('roleId', 'name code permissions description isSystemRole')
      .populate('organizationId', 'name')
      .select('-passwordHash');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/users/:id
const updateUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (
      req.role !== 'platform_admin' &&
      req.role !== 'consultant' &&
      user.organizationId?.toString() !== req.organizationId?.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Unauthorized to update user outside your organization' });
    }

    const { name, title, department, roleCode, roleId, password } = req.body;
    if (name) user.name = name.trim();
    if (title !== undefined) user.title = title;
    if (department !== undefined) user.department = department;

    if (req.role === 'platform_admin' || req.role === 'consultant' || req.role === 'org_admin') {
      if (roleId) {
        const role = await Role.findById(roleId);
        if (role) user.roleId = role._id;
      } else if (roleCode) {
        const role = await Role.findOne({ code: roleCode });
        if (role) user.roleId = role._id;
      }
    }

    if (password) {
      const salt = await bcrypt.genSalt(10);
      user.passwordHash = await bcrypt.hash(password, salt);
    }

    await user.save();
    const updated = await User.findById(user._id)
      .populate('roleId', 'name code permissions description isSystemRole')
      .populate('organizationId', 'name')
      .select('-passwordHash');

    await logAuditAction({
      organizationId: user.organizationId || req.organizationId,
      actorId: req.user._id,
      resourceType: 'User',
      resourceId: user._id,
      action: 'UPDATE',
      newValue: { name: user.name, title: user.title, department: user.department, roleId: user.roleId },
      reason: `User profile updated for ${user.name}`
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/users/:id/status
const updateUserStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['active', 'inactive', 'suspended'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (
      req.role !== 'platform_admin' &&
      req.role !== 'consultant' &&
      user.organizationId?.toString() !== req.organizationId?.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Unauthorized to change status for user outside your organization' });
    }

    if (String(user._id) === String(req.user._id) && status !== 'active') {
      return res.status(400).json({ success: false, message: 'You cannot block or deactivate your own account' });
    }

    const previousStatus = user.status;
    user.status = status;
    await user.save();

    await logAuditAction({
      organizationId: user.organizationId || req.organizationId,
      actorId: req.user._id,
      resourceType: 'User',
      resourceId: user._id,
      action: 'STATUS_CHANGE',
      previousValue: { status: previousStatus },
      newValue: { status },
      reason:
        status === 'suspended'
          ? `User ${user.name} blocked/suspended`
          : status === 'active'
            ? `User ${user.name} activated/unblocked`
            : `User ${user.name} deactivated`
    });

    res.json({ success: true, message: `User status changed to ${status}`, data: { id: user._id, status } });
  } catch (error) {
    next(error);
  }
};

// @route   PATCH /api/v1/users/:id/permissions
const updateUserPermissions = async (req, res, next) => {
  try {
    const { customPermissions } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check organization boundary if not platform admin or consultant
    if (
      req.role !== 'platform_admin' &&
      req.role !== 'consultant' &&
      user.organizationId?.toString() !== req.organizationId?.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized to modify permissions for user outside your organization'
      });
    }

    user.customPermissions = Array.isArray(customPermissions) ? customPermissions : [];
    await user.save();

    const updated = await User.findById(user._id)
      .populate('roleId', 'name code permissions description isSystemRole')
      .populate('organizationId', 'name')
      .select('-passwordHash');

    await logAuditAction({
      organizationId: user.organizationId,
      actorId: req.user._id,
      resourceType: 'User',
      resourceId: user._id,
      action: 'UPDATE',
      newValue: { customPermissions: user.customPermissions },
      reason: `Direct authorization and permissions adjusted for ${user.name}`
    });

    res.json({
      success: true,
      message: `Permissions updated successfully for ${user.name}`,
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @route   DELETE /api/v1/users/:id
const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (
      req.role !== 'platform_admin' &&
      req.role !== 'consultant' &&
      user.organizationId?.toString() !== req.organizationId?.toString()
    ) {
      return res.status(403).json({ success: false, message: 'Unauthorized to remove user outside your organization' });
    }

    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    const orgId = user.organizationId || req.organizationId;
    const deletedName = user.name;
    const deletedEmail = user.email;

    await User.findByIdAndDelete(user._id);

    await logAuditAction({
      organizationId: orgId,
      actorId: req.user._id,
      resourceType: 'User',
      resourceId: user._id,
      action: 'DELETE',
      previousValue: { name: deletedName, email: deletedEmail },
      reason: `User ${deletedName} (${deletedEmail}) permanently removed`
    });

    res.json({ success: true, message: `User ${deletedName} removed successfully` });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listUsers,
  createUser,
  getUserById,
  updateUser,
  updateUserStatus,
  updateUserPermissions,
  deleteUser
};
