const { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    SlashCommandBuilder, 
    REST, 
    Routes,
    PermissionFlagsBits,
    ChannelType,
    StringSelectMenuBuilder
} = require('discord.js');
require('dotenv').config();

const { joinVoiceChannel } = require('@discordjs/voice');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

const activeTickets = new Map();

const commands = [
    new SlashCommandBuilder()
        .setName('ticket-panel')
        .setDescription('Ticket panelini oluşturur')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    
    new SlashCommandBuilder()
        .setName('ticket-kapat')
        .setDescription('Mevcut ticketı kapatır')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    
    new SlashCommandBuilder()
        .setName('ticket-ekle')
        .setDescription('Ticketa kullanıcı ekler')
        .addUserOption(option =>
            option.setName('kullanici')
                .setDescription('Ticketa eklenecek kullanıcı')
                .setRequired(true)
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    
    new SlashCommandBuilder()
        .setName('ticket-cikar')
        .setDescription('Ticketten kullanıcı çıkarır')
        .addUserOption(option =>
            option.setName('kullanici')
                .setDescription('Ticketten çıkarılacek kullanıcı')
                .setRequired(true)
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
    
    new SlashCommandBuilder()
        .setName('ticket-ayarla')
        .setDescription('Ticket kategorisini ayarlar')
        .addChannelOption(option =>
            option.setName('kategori')
                .setDescription('Ticketların oluşturulacağı kategori')
                .setRequired(true)
                .addChannelTypes(ChannelType.GuildCategory)
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
];

process.on('unhandledRejection', (error) => {
    console.error('Unhandled Promise Rejection:', error);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    process.exit(1);
});

client.once('ready', async () => {
    console.log(`✅ ${client.user.tag} ticket botu olarak aktif!`);

    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

    try {
        console.log('🔄 Ticket komutları kaydediliyor...');
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        console.log('✅ Ticket komutları başarıyla kaydedildi!');
    } catch (error) {
        console.error('❌ Komut kaydetme hatası:', error);
    }

    try {
        client.user.setPresence({
            activities: [{ name: 'Neverours', type: 3 }],
            status: 'online'
        });
    } catch (error) {
        console.error('Presence ayarlama hatası:', error);
    }

    try {
        const guild = client.guilds.cache.get(process.env.GUILD_ID);
        const voiceChannel = guild?.channels.cache.get(process.env.VOICE_CHANNEL_ID);

        if (!guild || !voiceChannel || voiceChannel.type !== 2) {
            console.error('❌ Sunucu veya ses kanalı bulunamadı ya da türü yanlış.');
            return;
        }

        joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId: guild.id,
            adapterCreator: guild.voiceAdapterCreator,
            selfDeaf: true,
        });

        console.log('🔊 Bot ses kanalına başarıyla katıldı!');
    } catch (error) {
        console.error('❌ Ses kanalına katılırken hata:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;

    try {
        switch (commandName) {
            case 'ticket-panel':
                await createTicketPanel(interaction);
                break;
            case 'ticket-kapat':
                await closeTicket(interaction);
                break;
            case 'ticket-ekle':
                await addUserToTicket(interaction);
                break;
            case 'ticket-cikar':
                await removeUserFromTicket(interaction);
                break;
            case 'ticket-ayarla':
                await setTicketCategory(interaction);
                break;
        }
    } catch (error) {
        console.error('Komut işleme hatası:', error);
        
        const errorMessage = { 
            content: '❌ Komut işlenirken bir hata oluştu!', 
            ephemeral: true 
        };
        
        try {
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(errorMessage);
            } else {
                await interaction.reply(errorMessage);
            }
        } catch (err) {
            console.error('Error message gönderme hatası:', err);
        }
    }
});

client.on('interactionCreate', async interaction => {
    try {
        if (interaction.isButton()) {
            await interaction.deferReply({ ephemeral: true });
            switch (interaction.customId) {
                case 'create_ticket_legal':
                    await createTicketChannel(interaction, true);
                    break;
                case 'create_ticket_illegal':
                    await createTicketChannel(interaction, false);
                    break;
                case 'close_ticket':
                    await closeCurrentTicket(interaction);
                    break;
                case 'claim_ticket':
                    await claimTicket(interaction);
                    break;
            }

        }
    } catch (error) {
        console.error('Etkileşim işleme hatası:', error);
        
        const errorMessage = { 
            content: '❌ İşlem sırasında bir hata oluştu!' 
        };
        
        try {
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(errorMessage);
            } else {
                await interaction.reply({ ...errorMessage, ephemeral: true });
            }
        } catch (err) {
            console.error('Error message gönderme hatası:', err);
        }
    }
});

async function safeReply(interaction, options) {
    try {
        if (interaction.replied || interaction.deferred) {
            return await interaction.followUp(options);
        } else {
            return await interaction.reply(options);
        }
    } catch (error) {
        console.error('❌ safeReply başarısız:', error);
    }
}

async function createTicketPanel(interaction) {
    const embed = new EmbedBuilder()
        .setAuthor({ name: "Nevers Ekip Ticket", })       
        .setImage("https://cdn.discordapp.com/banners/1224404348235415573/a_2f647e2b9f475eac3ddaf40850b716bf.gif?size=1024")
        .setFooter({ text: "Nevers", });
        
const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
        .setCustomId('create_ticket_legal')
        .setLabel('🎫 Legal Ekip')
        .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
        .setCustomId('create_ticket_illegal')
        .setLabel('🎫 Illegal Ekip')
        .setStyle(ButtonStyle.Danger)
);

    await interaction.reply({
        embeds: [embed],
        components: [row],
    });
}


async function createTicketChannel(interaction, IsLegal) {
    const category = IsLegal ? 'Legal' : 'Illegal';
    const user = interaction.user;
    const guild = interaction.guild;
    const prefix = IsLegal ? 'legal' : 'illegal';
    const notifyRoleId = IsLegal ? process.env.LEGAL_NOTIFY_ROLE_ID : process.env.ILLEGAL_NOTIFY_ROLE_ID;
    const existingTicket = activeTickets.get(user.id);
    if (existingTicket) {
        const existingChannel = guild.channels.cache.get(existingTicket);
        if (existingChannel) {
            if (!interaction.deferred && !interaction.replied) {
                await interaction.reply({
                    content: `❌ Zaten aktif bir ticketınız var: <#${existingTicket}>`,
                    flags: 64
                });
            } else {
                await interaction.followUp({
                    content: `❌ Zaten aktif bir ticketınız var: <#${existingTicket}>`,
                    flags: 64
                });
            }
            return;
        } else {
            activeTickets.delete(user.id);
        }
    }

    try {
        if (!interaction.deferred && !interaction.replied) {
            await interaction.deferReply({ flags: 64 });
        }

        const ticketChannel = await guild.channels.create({
            name: `${prefix}-${user.username.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            type: ChannelType.GuildText,
            parent: process.env.TICKET_CATEGORY_ID || null,
            permissionOverwrites: [
                {
                    id: guild.roles.everyone,
                    deny: [PermissionFlagsBits.ViewChannel]
                },
                {
                    id: user.id,
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ReadMessageHistory,
                        PermissionFlagsBits.AttachFiles,
                        PermissionFlagsBits.EmbedLinks
                    ]
                },
                {
                    id: client.user.id,
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ManageChannels,
                        PermissionFlagsBits.ReadMessageHistory,
                        PermissionFlagsBits.AttachFiles,
                        PermissionFlagsBits.EmbedLinks
                    ]
                }
            ]
        });

        if (process.env.SUPPORT_ROLE_ID) {
            try {
                await ticketChannel.permissionOverwrites.edit(process.env.SUPPORT_ROLE_ID, {
                    ViewChannel: true,
                    SendMessages: true,
                    ReadMessageHistory: true,
                    AttachFiles: true,
                    EmbedLinks: true
                });
            } catch (error) {
                console.error('Support role ekleme hatası:', error);
            }
        }

        activeTickets.set(user.id, ticketChannel.id);

        const categoryEmojis = { 'Legal': '🎫', 'Illegal': '🎫' };
        const categoryNames = { 'Legal': 'Legal Ekip', 'Illegal': 'Illegal Ekip' };

        const ticketEmbed = new EmbedBuilder()
            .setTitle(`${categoryEmojis[category]} ${categoryNames[category]} Ticket`)
            .setDescription(`Merhaba ${user}, ticket'ınız oluşturuldu!\n\nEkibimiz en kısa sürede size yardımcı olacak.`)
            .setColor('#ffff00')
            .addFields(
                { name: '👤 Kullanıcı', value: `${user}`, inline: true },
                { name: '📂 Kategori', value: categoryNames[category], inline: true },
                { name: '🕐 Oluşturulma', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true }
            )
            .setThumbnail("https://cdn.discordapp.com/banners/1224404348235415573/a_2f647e2b9f475eac3ddaf40850b716bf.gif?size=1024")
            .setTimestamp();

        const ticketButtons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('claim_ticket')
                .setLabel('🔒 Ticket\'ı Üstlen')
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId('close_ticket')
                .setLabel('❌ Ticket\'ı Kapat')
                .setStyle(ButtonStyle.Danger)
        );

        await ticketChannel.send({
            content: `${user} - Ticket oluşturuldu!\n<@&${IsLegal ? process.env.LEGAL_NOTIFY_ROLE_ID : process.env.ILLEGAL_NOTIFY_ROLE_ID}>`,
            embeds: [ticketEmbed],
            components: [ticketButtons]
        });

        await interaction.editReply({
            content: `✅ Ticket'ınız oluşturuldu: ${ticketChannel}`
        });

    } catch (error) {
        console.error('Ticket oluşturma hatası:', error);

        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
                content: '❌ Ticket oluşturulurken bir hata oluştu!',
                flags: 64
            });
        } else {
            await interaction.followUp({
                content: '❌ Ticket oluşturulurken bir hata oluştu!',
                flags: 64
            });
        }
    }
}



async function claimTicket(interaction) {
    const supportRoleId = process.env.SUPPORT_ROLE_ID;

    if (!interaction.member.roles.cache.has(supportRoleId)) {
        const msg = '❌ Bu işlemi gerçekleştirmek için yetkiniz yok.';
        return interaction.replied || interaction.deferred
            ? await interaction.followUp({ content: msg })
            : await interaction.reply({ content: msg });
    }

    const channel = interaction.channel;

    try {
        await channel.setTopic(`claimed_by:${interaction.user.id}`);

        const messages = await channel.messages.fetch({ limit: 10 });
        const ticketMessage = messages.find(m =>
            m.author.id === interaction.client.user.id &&
            m.embeds.length > 0 &&
            m.components.length > 0
        );

        if (!ticketMessage) {
            const msg = '❌ Ticket mesajı bulunamadı.';
            return interaction.replied || interaction.deferred
                ? await interaction.followUp({ content: msg })
                : await interaction.reply({ content: msg });
        }

        const oldEmbed = ticketMessage.embeds[0];
        const newEmbed = EmbedBuilder.from(oldEmbed)
            .setDescription(`${oldEmbed.description ?? ''}\n\n🔒 Bu ticket ${interaction.user} tarafından üstlenildi.`)
            .setColor('#ff9900');

        await ticketMessage.edit({ embeds: [newEmbed] });

        return interaction.replied || interaction.deferred
            ? await interaction.followUp({ content: '✅ Ticket başarıyla üstlenildi.' })
            : await interaction.reply({ content: '✅ Ticket başarıyla üstlenildi.' });

    } catch (err) {
        console.error('Ticket claim sırasında hata:', err);
        const msg = '❌ Ticket üstlenilirken bir hata oluştu!';
        return interaction.replied || interaction.deferred
            ? await interaction.followUp({ content: msg })
            : await interaction.reply({ content: msg });
    }
}

async function closeCurrentTicket(interaction) {
    const channel = interaction.channel;
    const supportRoleId = process.env.SUPPORT_ROLE_ID;
    const member = interaction.member;

    const supportRole = interaction.guild.roles.cache.get(supportRoleId);
    if (!supportRole) {
        return await safeReply(interaction, {
            content: '❌ SUPPORT_ROLE_ID geçerli bir rol değil!',
            flags: 64
        });
    }

    if (member.roles.highest.position < supportRole.position) {
        return await safeReply(interaction, {
            content: '❌ Bu komutu kullanmak için yetkin yok!',
            flags: 64
        });
    }

    if (!/^(ticket|legal|illegal)-/.test(channel.name)) {
        return await safeReply(interaction, {
            content: '❌ Bu komut sadece ticket kanallarında kullanılabilir!',
            flags: 64
        });
    }

    const embed = new EmbedBuilder()
        .setTitle('🔒 Ticket Kapatılıyor')
        .setDescription('Ticket 3 saniye içinde kapatılacak.')
        .setColor('#ff0000')
        .setTimestamp();

    await safeReply(interaction, { embeds: [embed], flags: 64 });

    let ticketOwner = null;
    for (const [userId, channelId] of activeTickets.entries()) {
        if (channelId === channel.id) {
            ticketOwner = userId;
            activeTickets.delete(userId);
            break;
        }
    }

    let claimedByUser = null;
    const topic = channel.topic;
    if (topic && topic.startsWith('claimed_by:')) {
        const claimedId = topic.split('claimed_by:')[1];
        claimedByUser = await channel.guild.members.fetch(claimedId).catch(() => null);
    }

    setTimeout(async () => {
        try {
            await createAutoTranscript(channel, interaction.user, ticketOwner, claimedByUser?.user);
            await channel.delete('Ticket kapatıldı');
        } catch (error) {
            console.error('Kanal silme hatası:', error);
        }
    }, 3000);
}

async function createTranscript(interaction) {
    await interaction.deferReply();
    
    try {
        const channel = interaction.channel;
        const messages = await channel.messages.fetch({ limit: 100 });
        
        let transcript = `Ticket Transcript - ${channel.name}\n`;
        transcript += `Oluşturulma: ${new Date().toLocaleString('tr-TR')}\n`;
        transcript += '='.repeat(50) + '\n\n';
        
        const sortedMessages = Array.from(messages.values()).reverse();
        
        sortedMessages.forEach(msg => {
            if (msg.author.bot) return;
            const timestamp = msg.createdAt.toLocaleString('tr-TR');
            const author = msg.author.tag;
            let content = msg.content || '[Embed/Dosya içeriği]';
            
            if (msg.embeds.length > 0) {
                content += ` [${msg.embeds.length} Embed]`;
            }
            if (msg.attachments.size > 0) {
                content += ` [${msg.attachments.size} Dosya]`;
            }
            
            transcript += `[${timestamp}] ${author}: ${content}\n`;
        });

        const attachment = {
            attachment: Buffer.from(transcript, 'utf-8'),
            name: `transcript-${channel.name}-${Date.now()}.txt`
        };
        
        await interaction.editReply({
            content: '📄 Ticket transcript\'i oluşturuldu:',
            files: [attachment]
        });
    } catch (error) {
        console.error('Transcript oluşturma hatası:', error);
        await interaction.editReply({
            content: '❌ Transcript oluşturulurken bir hata oluştu!'
        });
    }
}

async function createAutoTranscript(channel, closedBy, ticketOwner, claimedBy = null) {
    try {
        const messages = await channel.messages.fetch({ limit: 100 });

        let transcript = `=== TICKET TRANSCRIPT ===\n`;
        transcript += `Ticket: ${channel.name}\n`;
        transcript += `Oluşturan: ${ticketOwner ? `<@${ticketOwner}>` : 'Bilinmiyor'}\n`;
        transcript += `Üstlenen: ${claimedBy ? `${claimedBy.tag}` : 'Üstlenen yok'}\n`;
        transcript += `Kapatan: ${closedBy.tag}\n`;
        transcript += `Kapatılma: ${new Date().toLocaleString('tr-TR')}\n`;
        transcript += `Toplam Mesaj: ${messages.size}\n`;
        transcript += '='.repeat(50) + '\n\n';

        const sortedMessages = Array.from(messages.values()).reverse();

        sortedMessages.forEach(msg => {
            if (msg.author.bot) return;
            const timestamp = msg.createdAt.toLocaleString('tr-TR');
            const author = msg.author.tag;
            let content = msg.content || '[Embed/Dosya içeriği]';

            if (msg.embeds.length > 0) {
                content += ` [${msg.embeds.length} Embed]`;
            }
            if (msg.attachments.size > 0) {
                const fileNames = Array.from(msg.attachments.values()).map(a => a.name).join(', ');
                content += ` [${msg.attachments.size} Dosya: ${fileNames}]`;
            }

            transcript += `[${timestamp}] ${author}: ${content}\n`;
        });

        const attachment = {
            attachment: Buffer.from(transcript, 'utf-8'),
            name: `transcript-${channel.name}-${Date.now()}.txt`
        };

        const logChannelId = process.env.LOG_CHANNEL_ID;
        if (logChannelId) {
            const logChannel = channel.guild.channels.cache.get(logChannelId);
            if (logChannel) {
                const logEmbed = new EmbedBuilder()
                    .setTitle('🔒 Ticket Kapatıldı')
                    .setColor('#ff0000')
                    .addFields(
                        { name: '🎫 Ticket', value: channel.name, inline: true },
                        { name: '👤 Oluşturan', value: ticketOwner ? `<@${ticketOwner}>` : 'Bilinmiyor', inline: true },
                        { name: '🧾 Üstlenen', value: claimedBy ? claimedBy.toString() : 'Üstlenen yok', inline: true },
                        { name: '🔒 Kapatan', value: closedBy.toString(), inline: true },
                        { name: '💬 Mesaj Sayısı', value: messages.size.toString(), inline: true },
                        { name: '🕐 Kapatılma', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true },
                        { name: '⏱️ Süre', value: getTicketDuration(channel), inline: true }
                    )
                    .setTimestamp()
                    .setFooter({ text: 'Ticket Sistemi', iconURL: client.user.displayAvatarURL() });

                await logChannel.send({
                    embeds: [logEmbed],
                    files: [attachment]
                });
            } else {
                console.warn('⚠️ Log kanalı bulunamadı!');
            }
        } else {
            console.warn('⚠️ LOG_CHANNEL_ID ayarlanmamış!');
        }

    } catch (error) {
        console.error('Otomatik transcript oluşturma hatası:', error);
    }
}

function getTicketDuration(channel) {
    try {
        const createdTime = channel.createdTimestamp;
        const currentTime = Date.now();
        const duration = currentTime - createdTime;
        
        const days = Math.floor(duration / (1000 * 60 * 60 * 24));
        const hours = Math.floor((duration % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
        
        if (days > 0) {
            return `${days}g ${hours}s ${minutes}d`;
        } else if (hours > 0) {
            return `${hours}s ${minutes}d`;
        } else {
            return `${minutes}d`;
        }
    } catch (error) {
        return 'Bilinmiyor';
    }
}

async function addUserToTicket(interaction) {
    const user = interaction.options.getUser('kullanici');
    const channel = interaction.channel;
    
    if (!channel.name.startsWith('ticket-')) {
        return await interaction.reply({
            content: '❌ Bu komut sadece ticket kanallarında kullanılabilir!',
            ephemeral: true
        });
    }
    
    try {
        await channel.permissionOverwrites.edit(user, {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true,
            AttachFiles: true,
            EmbedLinks: true
        });
        
        const embed = new EmbedBuilder()
            .setDescription(`✅ ${user} ticket'a eklendi!`)
            .setColor('#00ff00')
            .setTimestamp();
            
        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        console.error('Kullanıcı ekleme hatası:', error);
        await interaction.reply({
            content: '❌ Kullanıcı eklenirken bir hata oluştu!',
            ephemeral: true
        });
    }
}

async function removeUserFromTicket(interaction) {
    const user = interaction.options.getUser('kullanici');
    const channel = interaction.channel;
    
    if (!channel.name.startsWith('ticket-')) {
        return await interaction.reply({
            content: '❌ Bu komut sadece ticket kanallarında kullanılabilir!',
            ephemeral: true
        });
    }
    
    try {
        await channel.permissionOverwrites.delete(user);
        
        const embed = new EmbedBuilder()
            .setDescription(`✅ ${user} ticket'tan çıkarıldı!`)
            .setColor('#ff9900')
            .setTimestamp();
            
        await interaction.reply({ embeds: [embed] });
    } catch (error) {
        console.error('Kullanıcı çıkarma hatası:', error);
        await interaction.reply({
            content: '❌ Kullanıcı çıkarılırken bir hata oluştu!',
            ephemeral: true
        });
    }
}

async function closeTicket(interaction) {
    const channel = interaction.channel;
    
    if (!channel.name.startsWith('ticket-')) {
        return await interaction.reply({
            content: '❌ Bu komut sadece ticket kanallarında kullanılabilir!',
            ephemeral: true
        });
    }
    
    await closeCurrentTicket(interaction);
}

client.on('disconnect', () => {
    console.warn('⚠️ Bot bağlantısı kesildi!');
});

client.on('reconnecting', () => {
    console.log('🔄 Bot yeniden bağlanıyor...');
});

client.on('error', (error) => {
    console.error('❌ Bot hatası:', error);
});

if (!process.env.DISCORD_TOKEN) {
    console.error('❌ DISCORD_TOKEN bulunamadı! .env dosyasını kontrol edin.');
    process.exit(1);
}

client.login(process.env.DISCORD_TOKEN).catch(error => {
    console.error('❌ Bot giriş hatası:', error);
    process.exit(1);
});