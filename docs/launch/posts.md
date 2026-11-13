# Launch posts (drafts)

Replace `[demo]`, `[case study]` and `[code]` with real links once the site and repository are live. Post the video natively (uploaded, not linked) and put the links in the text or the first comment.

---

## LinkedIn

AI can build screens from your component library now. But who checks they follow your design rules?

Tools like json-render and A2UI make sure an AI only uses approved components. They don't stop it putting three primary buttons on one screen, using a 10 px gap when your scale says 8 or 12, or loading heavy photos for someone on a slow connection.

So I designed and built Bricklaw: design rules written as plain data, and a checker that tests every layout before it's shown. Each rule gets a pass or fail, with the element and the reason. If anything fails, the layout doesn't apply.

To test the idea at its hardest, I added hand-gesture editing through the webcam. Hands are imprecise, which is the point: when you resize with a pinch, it snaps to your design system's sizes instead of landing anywhere.

Some things I learned along the way:
→ My first version was correct and unusable. One old failure blocked every edit. Judging an edit by what it *adds* fixed it.
→ My own recordings found 13 usability problems I'd never have spotted by reading the code, including a button I accidentally resized to 170 px.
→ A 5-minute test plugin showed that Figma plugins can't use the camera. That, plus Figma shipping its own design-system checks, made me stop the plugin idea instead of building it.

It's open source, with 121 tests, and costs nothing to run.

Live demo: [demo]
Case study: [case study]
Code: [code]

#ProductDesign #DesignSystems #DesignEngineering #AI #UX

---

## X (thread)

**1/**
AI can build screens from your components now.

Nothing checks they follow your design rules.

So I built Bricklaw, and you can edit with your hands 👇 [video]

**2/**
Rules are plain data: "one primary button", "spacing from the scale", "nothing heavy on a slow network".

Every layout gets a verdict per rule. If one fails, the layout never reaches the screen.

**3/**
Hands are imprecise, which is why they make a good test.

Pinch to resize and it steps 32 → 36 → 40 → 48: it snaps to your system instead of landing anywhere.

(The first version let me make a 170 px button. My recordings caught it.)

**4/**
I also tested putting it in Figma. Plugins can't use the camera, and Figma now ships its own design-system checks.

So I stopped there and shipped the playground and the open-source checker instead.

**5/**
Live demo: [demo]
Case study: [case study]
Code (MIT): [code]

---

## Short version (one post, about 280 characters)

AI builds screens now. Nothing checks they follow your design rules.

I built Bricklaw: design rules as data, every layout checked before it's shown, and hand-gesture editing that snaps to your system.

Demo + case study: [demo]
