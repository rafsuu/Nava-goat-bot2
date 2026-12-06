// ১ ঘণ্টা = ৩,৬০০,০০০ মিলিসেকেন্ড
const INTERVAL_MS = 60 * 60 * 1000;

module.exports = {
	config: {
		name: "warning",
		aliases: ["alive", "statuswarn"],
		version: "2.0",
		author: "Mehedi Ahmed",
		countDown: 5,
		role: 2,
		shortDescription: "Auto send alive message to all groups every 1 hour",
		longDescription: "Automatically sends a status message with Bangladesh date and time to all groups every 1 hour",
		category: "SYSTEM",
		guide: {
			en: "{pn}"
		}
	},

	onLoad: async function () {
		if (global.__rafsanAliveTimer) {
			clearInterval(global.__rafsanAliveTimer);
		}

		const sendWarningToAllGroups = async () => {
			try {
				// GoatBot V2 থেকে অ্যাক্টিভ api ও threadsData নেওয়া
				const api = global.GoatBot?.fcaApi || global.api;
				const threadsData = global.db?.threadsData || global.GoatBot?.threadsData;

				if (!api) return;

				// কোনো এক্সটার্নাল প্যাকেজ ছাড়াই বাংলাদেশের তারিখ ও সময়
				const now = new Date();
				const dateStr = now.toLocaleDateString("en-GB", {
					timeZone: "Asia/Dhaka"
				});
				const timeStr = now.toLocaleTimeString("en-US", {
					timeZone: "Asia/Dhaka",
					hour: "2-digit",
					minute: "2-digit",
					second: "2-digit",
					hour12: true
				});

				const text =
					`rafsan bos im alive 😎no tenson\n` +
					`📅 Date: ${dateStr}\n` +
					`⏰ Time (BD): ${timeStr}`;

				let allThreads = [];
				if (threadsData && typeof threadsData.getAll === "function") {
					allThreads = await threadsData.getAll();
				} else if (typeof api.getThreadList === "function") {
					allThreads = await new Promise((resolve) => {
						api.getThreadList(100, null, ["INBOX"], (err, list) => {
							resolve(err ? [] : list || []);
						});
					});
				}

				for (const thread of allThreads) {
					const threadID = thread.threadID;
					const isGroup =
						thread.isGroup === true ||
						(Array.isArray(thread.members) && thread.members.length > 0) ||
						(Array.isArray(thread.participantIDs) && thread.participantIDs.length > 2);

					if (!threadID || !isGroup) continue;

					try {
						await api.sendMessage(text, threadID);
						await new Promise((r) => setTimeout(r, 1000));
					} catch (e) {
						console.error(`[warning] Send failed for ${threadID}:`, e.message || e);
					}
				}
			} catch (err) {
				console.error("[warning] Loop error:", err);
			}
		};

		// বট সম্পূর্ণ লগইন হওয়ার ১৫ সেকেন্ড পর প্রথমবার পাঠাবে, এরপর প্রতি ১ ঘণ্টা পরপর
		setTimeout(sendWarningToAllGroups, 15000);
		global.__rafsanAliveTimer = setInterval(sendWarningToAllGroups, INTERVAL_MS);
	},

	onStart: async function ({ message, api, threadsData }) {
		const now = new Date();
		const dateStr = now.toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" });
		const timeStr = now.toLocaleTimeString("en-US", {
			timeZone: "Asia/Dhaka",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
			hour12: true
		});

		return message.reply(
			`✅ অটো-সার্ভিস চালু আছে!\n` +
			`📅 Date: ${dateStr}\n` +
			`⏰ Time (BD): ${timeStr}`
		);
	}
};
