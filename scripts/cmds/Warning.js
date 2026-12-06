const moment = require("moment-timezone");

// ১ ঘণ্টা = ৩,৬০০,০০০ মিলিসেকেন্ড
const INTERVAL_MS = 60 * 60 * 1000;

module.exports = {
	config: {
		name: "warning",
		aliases: ["alive", "statuswarn"],
		version: "1.0",
		author: "Mehedi Ahmed",
		countDown: 5,
		role: 2, // শুধু বট অ্যাডমিন/ওনার ম্যানুয়ালি চালাতে পারবে, তবে অটো-লুপ বট চালু হলেই চলবে
		shortDescription: "Auto send alive warning to all groups every 1 hour",
		longDescription: "Automatically sends a status message with Bangladesh date and time to all groups every 1 hour starting on bot launch",
		category: "SYSTEM",
		guide: {
			en: "{pn} [now]"
		}
	},

	onLoad: async function ({ api, threadsData }) {
		if (global.__rafsanAliveInterval) {
			clearInterval(global.__rafsanAliveInterval);
		}

		async function sendWarningToAllGroups() {
			try {
				const nowBd = moment().tz("Asia/Dhaka");
				const dateStr = nowBd.format("DD/MM/YYYY");
				const timeStr = nowBd.format("hh:mm:ss A");

				const text =
					`rafsan bos im alive 😎no tenson\n` +
					`📅 Date: ${dateStr}\n` +
					`⏰ Time (BD): ${timeStr}`;

				// সব থ্রেড/গ্রুপ সংগ্রহ করা
				let allThreads = [];
				if (threadsData && typeof threadsData.getAll === "function") {
					const data = await threadsData.getAll();
					allThreads = Array.isArray(data) ? data : Object.values(data || {});
				} else if (api && typeof api.getThreadList === "function") {
					const list = await new Promise((resolve) => {
						api.getThreadList(100, null, [], (err, res) => {
							resolve(err ? [] : res || []);
						});
					});
					allThreads = list;
				}

				for (const thread of allThreads) {
					const threadID = thread.threadID || thread.id;
					const isGroup =
						thread.isGroup === true ||
						(thread.threadInfo && thread.threadInfo.isGroup === true) ||
						(Array.isArray(thread.participantIDs) && thread.participantIDs.length > 2);

					if (!threadID || !isGroup) continue;

					try {
						await api.sendMessage(text, threadID);
						// মেসেজ রেট-লিমিট এড়াতে গ্রুপগুলোর মাঝে সামান্য বিরতি
						await new Promise((r) => setTimeout(r, 800));
					} catch (sendErr) {
						console.error(`[warning] Failed to send to group ${threadID}:`, sendErr?.message || sendErr);
					}
				}
			} catch (err) {
				console.error("[warning] Auto broadcast error:", err);
			}
		}

		// বট চালু হওয়ার কিছুক্ষণ পর প্রথমবার পাঠানো, এরপর প্রতি ১ ঘণ্টা পরপর
		setTimeout(sendWarningToAllGroups, 10000);
		global.__rafsanAliveInterval = setInterval(sendWarningToAllGroups, INTERVAL_MS);
	},

	onStart: async function ({ message, args }) {
		if (args[0] === "now" && typeof global.__rafsanAliveInterval !== "undefined") {
			return message.reply("🔄 অটো-ব্রডকাস্ট সার্ভিস সক্রিয় আছে এবং প্রতি ১ ঘণ্টা পরপর সব গ্রুপে মেসেজ পাঠাচ্ছে।");
		}
		return message.reply("✅ `warning` অটো-মেসেজ সার্ভিস চালু আছে (প্রতি ১ ঘণ্টা পরপর Bangladesh Time অনুযায়ী মেসেজ যায়)।");
	}
};
