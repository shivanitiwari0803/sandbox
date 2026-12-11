import { Router } from "express";
import passport from "passport";
import User from "../models/user.model.js";
import jwt from "jsonwebtoken";
import { sendAuthNotification } from "../config/mq.js";

const router = Router();

router.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
  }),
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false,
    failureRedirect: "/",
  }),
  async (req, res) => {
    try {
      const { id, displayName, emails, photos } = req.user;
      let user = await User.findOne({ googleId: id });

      await sendAuthNotification({
        userId : user._id,
        action: 'google_login',
        timestamp: new Date(),
        email: emails[0].value
      })

      if (!user) {
        user = new User({
          googleId: id,
          email: emails[0].value,
          name: displayName,
          avatar: photos[0].value,
        });
        await user.save();
      }
      const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
        expiresIn: "1h",
      });

      res.cookie("token", token, { httpOnly: true });
      res.redirect(process.env.CLIENT_URL || "http://localhost:5173");
    } catch (err) {
      console.error("Error during Google Authentication", err);
      res.redirect("/");
    }
  },
);

export default router;
