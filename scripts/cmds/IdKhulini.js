const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");

const ACCESS_TOKEN = "350685531728|62f8ce9f74b12f84c123cc23437a4a32";

// তোমার টেমপ্লেটের ডিরেক্ট ইমেজ লিংক এখানে বসাও
const TEMPLATE_URL = "https://i.postimg.cc/YOUR_TEMPLATE_LINK/id_khulini.jpg";

module.exports = {
	config: {
		name: "idkhulini",
		aliases: ["khulini", "noid"],
		version: "1.2",
		author: "Mehedi Ahmed",
		countDown: 5,
		role: 0,
		shortDescription: "Funny 'Ami ID khulte chaini' meme command",
		longDescription: "Put a tagged or replied user's profile picture clearly into the funny meme template",
		category: "FUN",
		guide: {
			en: "{pn} [@tag / reply / blank for self]"
		}
	},

	langs: {
		en: {
			error: "❌ ছবি তৈরি করতে সমস্যা হয়েছে, পরে আবার চেষ্টা করো।"
		}
	},

	onStart: async function ({ event, message, usersData, getLang, api }) {
		const mentions = Object.keys(event.mentions || {});
		const targetUid =
			mentions[0] ||
			(event.messageReply && event.messageReply.senderID) ||
			event.senderID;

		if (api && typeof api.setMessageReaction === "function") {
			try {
				await api.setMessageReaction("📸", event.messageID, () => {}, true);
			} catch {}
		}

		async function getFbProfilePic(userId, width = 1024, height = 1024) {
			const url = `https://graph.facebook.com/${userId}/picture?width=${width}&height=${height}&access_token=${ACCESS_TOKEN}&redirect=false`;
			try {
				const res = await axios.get(url);
				return res.data?.data?.url || null;
			} catch {
				return null;
			}
		}

		try {
			const avatarUrl =
				(await getFbProfilePic(targetUid, 1024, 1024)) ||
				(await usersData.getAvatarUrl(targetUid));

			if (!avatarUrl) {
				return message.reply(getLang("error"));
			}

			const tmpDir = path.join(__dirname, "tmp");
			if (!fs.existsSync(tmpDir)) {
				fs.mkdirSync(tmpDir, { recursive: true });
			}

			const [template, avatarImg] = await Promise.all([
				loadImage(TEMPLATE_URL),
				loadImage(avatarUrl)
			]);

			const canvas = createCanvas(template.width, template.height);
			const ctx = canvas.getContext("2d");

			// উচ্চ রেজোলিউশন ও শার্প রেন্ডারিং
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "high";

			// টেমপ্লেট ড্র করা
			ctx.drawImage(template, 0, 0, template.width, template.height);

			// মাঝের বৃত্তের পজিশন ও সাইজ
			const circleSize = Math.round(template.width * 0.44);
			const x = Math.round((template.width - circleSize) / 2);
			const y = Math.round(template.height * 0.245);

			ctx.save();
			ctx.beginPath();
			ctx.arc(
				x + circleSize / 2,
				y + circleSize / 2,
				circleSize / 2,
				0,
				Math.PI * 2,
				true
			);
			ctx.closePath();
			ctx.clip();

			// কোনো ডার্ক ওভারলে ছাড়া আসল স্পষ্ট PP বসানো
			ctx.drawImage(avatarImg, x, y, circleSize, circleSize);
			ctx.restore();

			const filePath = path.join(tmpDir, `idkhulini_${targetUid}_${Date.now()}.png`);
			fs.writeFileSync(filePath, canvas.toBuffer("image/png"));

			message.reply(
				{
					body: "🐸 বেচারা আসলেই আইডি খুলতে চায়নি!",
					attachment: fs.createReadStream(filePath)
				},
				async () => {
					try {
						fs.unlinkSync(filePath);
					} catch {}

					if (api && typeof api.setMessageReaction === "function") {
						try {
							await api.setMessageReaction("✅", event.messageID, () => {}, true);
						} catch {}
					}
				}
			);
		} catch (err) {
			console.error(err);
			return message.reply(getLang("error"));
		}
	}
};
