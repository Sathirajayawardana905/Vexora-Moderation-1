require('dotenv').config();

function ids(name) {
  return (process.env[name] || '').split(',').map(x => x.trim()).filter(Boolean);
}

const required = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID', 'APPROVAL_CHANNEL_ID'];
for (const key of required) {
  if (!process.env[key] || process.env[key].includes('YOUR_') || process.env[key].includes('PASTE_')) {
    throw new Error(`Missing or placeholder environment variable: ${key}`);
  }
}

module.exports = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,
  ownerIds: ids('OWNER_IDS'),
  requesterRoleIds: ids('REQUESTER_ROLE_IDS'),
  approverRoleIds: ids('APPROVER_ROLE_IDS'),
  managedRoleIds: ids('MANAGED_ROLE_IDS'),
  autoRoleId: process.env.AUTO_ROLE_ID || null,
  approvalChannelId: process.env.APPROVAL_CHANNEL_ID,
  auditChannelId: process.env.AUDIT_CHANNEL_ID || process.env.APPROVAL_CHANNEL_ID
};
