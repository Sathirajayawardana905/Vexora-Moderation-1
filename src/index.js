const {
  Client, GatewayIntentBits, Partials, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, Events, AuditLogEvent
} = require('discord.js');
const config = require('./config');
const store = require('./store');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildModeration],
  partials: [Partials.GuildMember]
});

const isOwner = id => config.ownerIds.includes(id);
const hasAnyRole = (member, roleIds) => roleIds.some(id => member.roles.cache.has(id));
const canRequest = member => isOwner(member.id) || hasAnyRole(member, config.requesterRoleIds);
const canApprove = member => isOwner(member.id) || hasAnyRole(member, config.approverRoleIds);
const safe = value => String(value).replaceAll('`', "'").slice(0, 900);

async function sendAudit(guild, title, description, color = 0x7C3AED) {
  try {
    const channel = await guild.channels.fetch(config.auditChannelId);
    if (!channel || !channel.isTextBased()) return;
    const embed = new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp();
    await channel.send({ embeds: [embed] });
  } catch (error) { console.error('Audit log failed:', error.message); }
}

function requestEmbed(req) {
  return new EmbedBuilder().setColor(0x7C3AED).setTitle(`VEXORA Role Request #${req.id}`)
    .addFields(
      { name: 'Requested by', value: `<@${req.requesterId}>`, inline: true },
      { name: 'Target member', value: `<@${req.targetId}>`, inline: true },
      { name: 'Action', value: req.action.toUpperCase(), inline: true },
      { name: 'Role', value: `<@&${req.roleId}>`, inline: true },
      { name: 'Reason', value: safe(req.reason) }
    ).setFooter({ text: 'Only approved VEXORA approvers can process this request.' }).setTimestamp(new Date(req.createdAt));
}

async function denyRequest(interaction, req, reason) {
  store.updateRequest(req.id, { status: 'denied', decidedBy: interaction.user.id, decisionReason: reason, decidedAt: new Date().toISOString() });
  await interaction.reply({ content: `Request #${req.id} denied.`, ephemeral: true });
  await sendAudit(interaction.guild, 'Role request denied', `Request **#${req.id}** was denied by <@${interaction.user.id}>.\nReason: ${safe(reason)}`, 0xEF4444);
}

client.once(Events.ClientReady, c => {
  console.log(`VEXORA Role Manager online as ${c.user.tag}`);
  console.log(`Guild configured: ${config.guildId}`);
});

client.on(Events.GuildMemberAdd, async member => {
  if (!config.autoRoleId) return;
  try {
    const role = await member.guild.roles.fetch(config.autoRoleId);
    if (!role || !config.managedRoleIds.includes(role.id)) {
      console.error('AUTO_ROLE_ID must also be included in MANAGED_ROLE_IDS.');
      return;
    }
    if (role.position >= member.guild.members.me.roles.highest.position) return;
    await member.roles.add(role, 'VEXORA automatic join role');
    await sendAudit(member.guild, 'Automatic role assigned', `Assigned <@&${role.id}> to <@${member.id}> on join.`, 0x22C55E);
  } catch (error) { console.error('Auto-role failed:', error); }
});

client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
  const added = newMember.roles.cache.filter(r => !oldMember.roles.cache.has(r.id) && config.managedRoleIds.includes(r.id));
  const removed = oldMember.roles.cache.filter(r => !newMember.roles.cache.has(r.id) && config.managedRoleIds.includes(r.id));
  if (!added.size && !removed.size) return;
  // Detection and alert only: do not automatically undo changes, because audit-log timing can be ambiguous.
  try {
    const logs = await newMember.guild.fetchAuditLogs({ type: AuditLogEvent.MemberRoleUpdate, limit: 5 });
    const entry = logs.entries.find(e => e.target?.id === newMember.id && Date.now() - e.createdTimestamp < 15000);
    const actor = entry?.executor;
    const actorIsBot = actor?.id === client.user.id;
    if (!actorIsBot) {
      await sendAudit(newMember.guild, 'Protected role changed outside bot workflow',
        `Member: <@${newMember.id}>\nAdded: ${added.map(r => `<@&${r.id}>`).join(', ') || 'None'}\nRemoved: ${removed.map(r => `<@&${r.id}>`).join(', ') || 'None'}\nActor: ${actor ? `<@${actor.id}>` : 'Unknown'}\n\nReview server permissions and audit logs.`, 0xF59E0B);
    }
  } catch (error) { console.error('Role-change audit check failed:', error.message); }
});

client.on(Events.InteractionCreate, async interaction => {
  if (interaction.isButton()) {
    const [verb, id] = interaction.customId.split(':');
    if (!['approve', 'deny'].includes(verb)) return;
    const buttonMember = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
    if (!buttonMember || !canApprove(buttonMember)) return interaction.reply({ content: 'You are not authorized to approve role requests.', ephemeral: true });
    const req = store.getRequest(id);
    if (!req || req.status !== 'pending') return interaction.reply({ content: 'This request is no longer pending.', ephemeral: true });
    if (verb === 'deny') return denyRequest(interaction, req, `Denied by <@${interaction.user.id}> using the approval panel.`);
    return processApproval(interaction, req);
  }

  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === 'vexora-help') {
    return interaction.reply({ ephemeral: true, embeds: [new EmbedBuilder().setColor(0x7C3AED).setTitle('VEXORA Role Manager')
      .setDescription('`/role request` — request a role change\n`/role pending` — list pending requests\n`/role approve` — approve by ID\n`/role deny` — deny by ID\n`/role managed` — list bot-controlled roles')] });
  }
  if (interaction.commandName !== 'role') return;
  const sub = interaction.options.getSubcommand();
  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member) return interaction.reply({ content: 'Could not verify your server membership. Try again.', ephemeral: true });

  if (sub === 'request') {
    if (!canRequest(member)) return interaction.reply({ content: 'You are not authorized to submit role requests.', ephemeral: true });
    const target = interaction.options.getMember('member');
    const role = interaction.options.getRole('role');
    const action = interaction.options.getString('action');
    const reason = interaction.options.getString('reason');
    if (!target) return interaction.reply({ content: 'Target member is not in this server.', ephemeral: true });
    if (!config.managedRoleIds.includes(role.id)) return interaction.reply({ content: 'That role is not on the bot-managed allowlist.', ephemeral: true });
    if (target.id === interaction.user.id) return interaction.reply({ content: 'You cannot request a role change for yourself.', ephemeral: true });
    if (target.id === interaction.guild.ownerId) return interaction.reply({ content: 'The server owner cannot be changed by this bot.', ephemeral: true });
    if (role.managed || role.id === interaction.guild.id) return interaction.reply({ content: 'That role cannot be assigned by this bot.', ephemeral: true });
    const botHighest = interaction.guild.members.me.roles.highest;
    if (role.position >= botHighest.position) return interaction.reply({ content: 'The bot role must be higher than the requested role in Server Settings → Roles.', ephemeral: true });
    if (action === 'add' && target.roles.cache.has(role.id)) return interaction.reply({ content: 'That member already has this role.', ephemeral: true });
    if (action === 'remove' && !target.roles.cache.has(role.id)) return interaction.reply({ content: 'That member does not have this role.', ephemeral: true });
    const req = store.createRequest({ guildId: interaction.guildId, requesterId: interaction.user.id, targetId: target.id, roleId: role.id, action, reason });
    const channel = await interaction.guild.channels.fetch(config.approvalChannelId);
    if (!channel || !channel.isTextBased()) return interaction.reply({ content: 'Approval channel is missing or is not a text channel. Ask an administrator to fix APPROVAL_CHANNEL_ID.', ephemeral: true });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`approve:${req.id}`).setLabel('Approve').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`deny:${req.id}`).setLabel('Deny').setStyle(ButtonStyle.Danger)
    );
    await channel.send({ content: config.approverRoleIds.map(id => `<@&${id}>`).join(' '), embeds: [requestEmbed(req)], components: [row], allowedMentions: { roles: config.approverRoleIds } });
    return interaction.reply({ content: `Your request was submitted. Request ID: **#${req.id}**`, ephemeral: true });
  }

  if (sub === 'approve') {
    if (!canApprove(member)) return interaction.reply({ content: 'You are not authorized to approve role requests.', ephemeral: true });
    const req = store.getRequest(interaction.options.getString('id'));
    if (!req || req.status !== 'pending') return interaction.reply({ content: 'Pending request not found.', ephemeral: true });
    return processApproval(interaction, req);
  }

  if (sub === 'deny') {
    if (!canApprove(member)) return interaction.reply({ content: 'You are not authorized to deny role requests.', ephemeral: true });
    const req = store.getRequest(interaction.options.getString('id'));
    if (!req || req.status !== 'pending') return interaction.reply({ content: 'Pending request not found.', ephemeral: true });
    return denyRequest(interaction, req, interaction.options.getString('reason'));
  }

  if (sub === 'pending') {
    if (!canApprove(member)) return interaction.reply({ content: 'Only approvers can view the pending queue.', ephemeral: true });
    const list = store.pendingRequests().filter(r => r.guildId === interaction.guildId).slice(0, 15);
    const body = list.length ? list.map(r => `**#${r.id}** — ${r.action} <@&${r.roleId}> for <@${r.targetId}> (requested by <@${r.requesterId}>)`).join('\n') : 'No pending requests.';
    return interaction.reply({ content: body, ephemeral: true });
  }

  if (sub === 'managed') {
    const names = await Promise.all(config.managedRoleIds.map(async id => {
      const role = await interaction.guild.roles.fetch(id).catch(() => null);
      return role ? `• ${role.name} (<@&${id}>)` : `• Unknown role ID: ${id}`;
    }));
    return interaction.reply({ content: `**Bot-managed roles**\n${names.join('\n') || 'No roles configured.'}`, ephemeral: true });
  }
});

async function processApproval(interaction, req) {
  await interaction.deferReply({ ephemeral: true });
  try {
    if (req.guildId !== interaction.guildId) return interaction.editReply('This request belongs to another server.');
    const role = await interaction.guild.roles.fetch(req.roleId);
    const target = await interaction.guild.members.fetch(req.targetId);
    if (!role || !target || !config.managedRoleIds.includes(req.roleId)) return interaction.editReply('Role or member no longer exists, or role is no longer managed.');
    const botMember = interaction.guild.members.me;
    if (role.managed || role.position >= botMember.roles.highest.position) return interaction.editReply('Cannot assign this role. Check the bot role hierarchy.');
    if (target.id === interaction.guild.ownerId) return interaction.editReply('The server owner cannot be changed by this bot.');
    if (req.action === 'add') await target.roles.add(role, `Approved VEXORA request #${req.id} by ${interaction.user.id}`);
    else await target.roles.remove(role, `Approved VEXORA request #${req.id} by ${interaction.user.id}`);
    store.updateRequest(req.id, { status: 'approved', decidedBy: interaction.user.id, decidedAt: new Date().toISOString() });
    await interaction.editReply(`Request #${req.id} approved. ${req.action === 'add' ? 'Assigned' : 'Removed'} **${role.name}** ${req.action === 'add' ? 'to' : 'from'} <@${target.id}>.`);
    await sendAudit(interaction.guild, 'Role request approved', `Request **#${req.id}**\nApprover: <@${interaction.user.id}>\nTarget: <@${target.id}>\nAction: ${req.action}\nRole: <@&${role.id}>\nRequester: <@${req.requesterId}>`, 0x22C55E);
  } catch (error) {
    console.error('Role approval failed:', error);
    await interaction.editReply('Role update failed. Check the bot Manage Roles permission, role hierarchy, and console logs.');
  }
}

client.login(config.token);
