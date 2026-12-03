const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const config = require('./config');

const commands = [
  new SlashCommandBuilder().setName('role').setDescription('VEXORA controlled role management')
    .addSubcommand(s => s.setName('request').setDescription('Request a role change for a member')
      .addUserOption(o => o.setName('member').setDescription('Member to update').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to assign or remove').setRequired(true))
      .addStringOption(o => o.setName('action').setDescription('Choose the requested action').setRequired(true)
        .addChoices({ name: 'Add role', value: 'add' }, { name: 'Remove role', value: 'remove' }))
      .addStringOption(o => o.setName('reason').setDescription('Reason for this change').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('approve').setDescription('Approve a pending role request')
      .addStringOption(o => o.setName('id').setDescription('Request ID').setRequired(true)))
    .addSubcommand(s => s.setName('deny').setDescription('Deny a pending role request')
      .addStringOption(o => o.setName('id').setDescription('Request ID').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason for denial').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('pending').setDescription('List pending role requests'))
    .addSubcommand(s => s.setName('managed').setDescription('Show roles controlled by this bot'))
    .setDMPermission(false),
  new SlashCommandBuilder().setName('vexora-help').setDescription('Show VEXORA Role Manager commands').setDMPermission(false)
].map(c => c.toJSON());

(async () => {
  const rest = new REST({ version: '10' }).setToken(config.token);
  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
  console.log('Successfully registered VEXORA slash commands.');
})().catch(err => { console.error('Command registration failed:', err); process.exit(1); });
