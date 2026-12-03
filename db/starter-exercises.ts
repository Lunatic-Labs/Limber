// DRAFT starter exercise library for review by the clinical advisor.
// Sample data only. Seeded into each physician's own library (see activities.md).
// `details` is plain-language "how to"; sets/reps/hold/frequency are left to the
// physician to fill in per assignment. Trim, reword, or remove freely.

export const EXERCISE_CATEGORIES = [
  "Neck",
  "Shoulder & scapula",
  "Elbow, wrist & hand",
  "Core & spine",
  "Hip & pelvis",
  "Knee & thigh",
  "Ankle & foot",
  "Balance, gait & functional",
  "Stretching & mobility",
  "Neuro, vestibular & breathing",
] as const;

export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

export type StarterExercise = {
  name: string;
  category: ExerciseCategory;
  details: string;
};

export const STARTER_EXERCISES: StarterExercise[] = [
  // ── Neck ──
  { category: "Neck", name: "Chin tucks", details: "Sit or stand tall. Gently draw your chin straight back, as if making a double chin, without tilting your head. Hold, then relax." },
  { category: "Neck", name: "Neck rotation", details: "Sitting tall, slowly turn your head to look over one shoulder, then the other. Move within a comfortable range." },
  { category: "Neck", name: "Neck side bending", details: "Sitting tall, slowly tilt one ear toward the same shoulder without raising the shoulder. Return to center and repeat on the other side." },
  { category: "Neck", name: "Isometric neck hold", details: "Place your hand on your forehead or the side of your head. Gently press your head into your hand without moving. Hold, then relax." },
  { category: "Neck", name: "Scapular squeezes", details: "Sitting or standing tall, squeeze your shoulder blades together and slightly down. Hold, then relax. Keep your neck relaxed." },
  { category: "Neck", name: "Upper trapezius stretch", details: "Sitting tall, gently tilt your ear toward your shoulder, using light hand pressure if comfortable. Keep the opposite shoulder down. Hold." },

  // ── Shoulder & scapula ──
  { category: "Shoulder & scapula", name: "Pendulum swings", details: "Lean forward with your good hand on a table. Let the other arm hang and gently swing it in small circles and back and forth using body motion." },
  { category: "Shoulder & scapula", name: "Wand shoulder flexion", details: "Lying on your back, hold a cane or stick with both hands. Use your good arm to help lift the stick overhead as far as comfortable. Lower slowly." },
  { category: "Shoulder & scapula", name: "Wall walks (finger ladder)", details: "Face a wall and walk your fingers up the wall as high as comfortable. Slowly walk them back down." },
  { category: "Shoulder & scapula", name: "Standing external rotation with band", details: "Elbow at your side bent to 90 degrees, a towel roll between elbow and body. Rotate your forearm outward against the band, then return slowly." },
  { category: "Shoulder & scapula", name: "Standing internal rotation with band", details: "Elbow at your side bent to 90 degrees. Rotate your forearm inward against the band, then return slowly." },
  { category: "Shoulder & scapula", name: "Band rows", details: "Anchor a band in front of you. Pull your elbows back while squeezing your shoulder blades together. Return slowly." },
  { category: "Shoulder & scapula", name: "Wall push-ups", details: "Hands on a wall at shoulder height. Bend your elbows to bring your chest toward the wall, then push back, keeping your body straight." },
  { category: "Shoulder & scapula", name: "Cross-body shoulder stretch", details: "Bring one arm across your chest. Use the other hand to gently pull it closer until you feel a stretch at the back of the shoulder. Hold." },
  { category: "Shoulder & scapula", name: "Doorway chest stretch", details: "Stand in a doorway with your forearm on the frame, elbow bent. Step forward gently until you feel a stretch across your chest. Hold." },

  // ── Elbow, wrist & hand ──
  { category: "Elbow, wrist & hand", name: "Elbow flexion and extension", details: "Slowly bend your elbow to bring your hand toward your shoulder, then fully straighten it. Move smoothly." },
  { category: "Elbow, wrist & hand", name: "Forearm pronation and supination", details: "Elbow at your side, bent to 90 degrees. Slowly rotate your palm up, then palm down." },
  { category: "Elbow, wrist & hand", name: "Wrist flexion and extension", details: "Rest your forearm on a table with your hand over the edge. Slowly bend your wrist up and down." },
  { category: "Elbow, wrist & hand", name: "Wrist curls with light weight", details: "Forearm supported on a table, holding a light weight. Slowly curl your wrist up, then lower with control." },
  { category: "Elbow, wrist & hand", name: "Wrist flexor and extensor stretch", details: "Extend your arm in front. Use the other hand to gently bend your wrist up, then down, until you feel a stretch in the forearm. Hold." },
  { category: "Elbow, wrist & hand", name: "Putty or ball squeezes", details: "Squeeze a soft ball or putty in your hand and hold briefly, then release slowly." },
  { category: "Elbow, wrist & hand", name: "Tendon gliding", details: "Move your fingers slowly through a series of positions: straight, hook fist, full fist, straight fist. Return to straight each time." },
  { category: "Elbow, wrist & hand", name: "Median nerve glide", details: "Move your arm and wrist slowly through the guided positions your therapist showed you. Keep it gentle and stop if you feel tingling or sharp pain." },
  { category: "Elbow, wrist & hand", name: "Thumb opposition", details: "Touch the tip of your thumb to the tip of each finger in turn, making a clear 'O' shape each time." },

  // ── Core & spine ──
  { category: "Core & spine", name: "Pelvic tilts", details: "Lying on your back with knees bent, flatten your lower back to the floor by tightening your stomach, then relax." },
  { category: "Core & spine", name: "Abdominal bracing", details: "Lying on your back with knees bent, gently tighten your stomach muscles as if bracing for a light poke. Keep breathing. Hold." },
  { category: "Core & spine", name: "Cat-cow", details: "On hands and knees, slowly arch your back up, then let it sag down gently. Move within a comfortable range." },
  { category: "Core & spine", name: "Bridge", details: "Lying on your back with knees bent, squeeze your buttocks and lift your hips until your body is in a straight line. Lower slowly." },
  { category: "Core & spine", name: "Bird dog", details: "On hands and knees, reach one arm forward and the opposite leg back, keeping your back level. Return and switch sides." },
  { category: "Core & spine", name: "Dead bug", details: "Lying on your back, arms up and knees bent over hips. Slowly lower one arm and the opposite leg toward the floor while keeping your back flat. Return and switch." },
  { category: "Core & spine", name: "Plank (modified on knees)", details: "On forearms and knees, hold your body in a straight line from knees to head. Keep your stomach braced and breathe." },
  { category: "Core & spine", name: "Side plank", details: "Lying on your side, prop up on your forearm and lift your hips so your body is in a straight line. Hold, then switch sides." },
  { category: "Core & spine", name: "Prone press-ups", details: "Lying on your stomach, place your hands under your shoulders and gently press up, keeping your hips down. Lower slowly." },
  { category: "Core & spine", name: "Lower trunk rotation", details: "Lying on your back with knees bent, slowly let both knees fall to one side, then the other, keeping shoulders flat." },

  // ── Hip & pelvis ──
  { category: "Hip & pelvis", name: "Clamshell", details: "Lying on your side with knees bent and feet together, lift your top knee while keeping your feet touching and hips still. Lower slowly." },
  { category: "Hip & pelvis", name: "Side-lying hip abduction", details: "Lying on your side, lift your top leg straight up and slightly back, keeping your toes pointed forward. Lower slowly." },
  { category: "Hip & pelvis", name: "Glute bridge", details: "Lying on your back with knees bent, press through your heels and lift your hips, squeezing your buttocks. Lower with control." },
  { category: "Hip & pelvis", name: "Banded lateral walk", details: "With a band around your thighs or ankles, bend your knees slightly and step sideways, keeping tension on the band." },
  { category: "Hip & pelvis", name: "Hip flexor stretch (half-kneeling)", details: "Kneel on one knee, other foot forward. Tighten your stomach and gently shift forward until you feel a stretch at the front of the back hip. Hold." },
  { category: "Hip & pelvis", name: "Figure-4 stretch", details: "Lying on your back, cross one ankle over the opposite knee. Gently pull the supporting thigh toward your chest until you feel a stretch in the buttock. Hold." },
  { category: "Hip & pelvis", name: "Step-ups", details: "Step up onto a sturdy step with one foot, bring the other foot up, then step down slowly with control." },

  // ── Knee & thigh ──
  { category: "Knee & thigh", name: "Quad sets", details: "Sitting or lying with your leg straight, tighten the front thigh muscle by pressing the back of your knee down. Hold, then relax." },
  { category: "Knee & thigh", name: "Straight leg raise", details: "Lying on your back with one knee bent, tighten the thigh of the straight leg and lift it to the height of the bent knee. Lower slowly." },
  { category: "Knee & thigh", name: "Heel slides", details: "Lying on your back, slowly slide your heel toward your buttock, bending the knee as far as comfortable. Slide back." },
  { category: "Knee & thigh", name: "Seated knee extension", details: "Sitting in a chair, slowly straighten your knee to lift your foot, hold briefly, then lower with control." },
  { category: "Knee & thigh", name: "Hamstring curl (standing)", details: "Holding a counter for support, bend your knee to bring your heel toward your buttock. Lower slowly." },
  { category: "Knee & thigh", name: "Mini squat", details: "Feet shoulder-width apart, holding a counter if needed. Bend your knees a short way, keeping your weight on your heels, then stand back up." },
  { category: "Knee & thigh", name: "Wall sit", details: "Lean your back against a wall and slide down to a comfortable partial squat. Hold, then slide back up." },
  { category: "Knee & thigh", name: "Terminal knee extension with band", details: "With a band behind your knee, start with a slight bend and straighten your knee fully against the band. Return slowly." },
  { category: "Knee & thigh", name: "Standing quad stretch", details: "Holding a support, bend one knee and hold your ankle behind you, keeping knees together. Hold." },

  // ── Ankle & foot ──
  { category: "Ankle & foot", name: "Ankle pumps", details: "Lying or sitting with your leg supported, point your toes away, then pull them toward you. Repeat smoothly." },
  { category: "Ankle & foot", name: "Ankle alphabet", details: "Using your foot like a pencil, slowly trace each letter of the alphabet in the air with your big toe." },
  { category: "Ankle & foot", name: "Banded ankle inversion and eversion", details: "With a band around your forefoot, turn your foot inward, then outward, moving only at the ankle." },
  { category: "Ankle & foot", name: "Heel raises", details: "Standing and holding a support, rise onto your toes, then lower slowly." },
  { category: "Ankle & foot", name: "Towel scrunches", details: "Sit with your foot on a towel. Use your toes to scrunch the towel toward you." },
  { category: "Ankle & foot", name: "Short foot exercise", details: "With your foot flat, draw the ball of your foot toward your heel to lift your arch without curling your toes. Hold." },
  { category: "Ankle & foot", name: "Calf stretch (wall lean)", details: "Hands on a wall, one foot back with the heel down. Lean forward until you feel a stretch in the calf. Hold." },
  { category: "Ankle & foot", name: "Plantar fascia stretch", details: "Sitting, cross your ankle over your knee and gently pull your toes back toward your shin. Hold." },

  // ── Balance, gait & functional ──
  { category: "Balance, gait & functional", name: "Single-leg stance", details: "Stand near a counter. Lift one foot and balance on the other. Hold as long as you can safely, then switch." },
  { category: "Balance, gait & functional", name: "Tandem stance", details: "Stand with one foot directly in front of the other, heel to toe. Hold, near a counter for safety." },
  { category: "Balance, gait & functional", name: "Tandem walking (heel to toe)", details: "Walk in a straight line placing the heel of one foot directly in front of the toes of the other. Stay near a wall." },
  { category: "Balance, gait & functional", name: "Weight shifts", details: "Feet hip-width apart, slowly shift your weight side to side, then front to back, without moving your feet." },
  { category: "Balance, gait & functional", name: "Sit-to-stand", details: "From a chair, lean forward and stand up without using your hands if you can. Sit down slowly with control." },
  { category: "Balance, gait & functional", name: "Marching in place", details: "Stand tall near a support and lift your knees alternately, as if marching." },
  { category: "Balance, gait & functional", name: "Stair climbing", details: "Holding the rail, step up with the stronger leg first and down with the weaker leg first. Take your time." },
  { category: "Balance, gait & functional", name: "Interval walking", details: "Walk at a comfortable pace, alternating periods of faster walking with periods of slower walking." },

  // ── Stretching & mobility ──
  { category: "Stretching & mobility", name: "Hamstring stretch (supine with strap)", details: "Lying on your back, loop a strap around your foot and raise your straight leg until you feel a stretch behind the thigh. Hold." },
  { category: "Stretching & mobility", name: "Child's pose", details: "From hands and knees, sit your hips back toward your heels and reach your arms forward. Relax and breathe. Hold." },
  { category: "Stretching & mobility", name: "Thoracic extension over towel roll", details: "Lie on your back with a rolled towel across your mid-back, hands behind your head. Gently lean back over the roll. Hold." },
  { category: "Stretching & mobility", name: "Open book (thoracic rotation)", details: "Lying on your side with knees bent and arms in front, open your top arm across your body toward the floor behind you, following it with your eyes. Return." },
  { category: "Stretching & mobility", name: "Foam rolling", details: "Slowly roll the target muscle over a foam roller, pausing on tender spots for a few breaths. Avoid rolling directly over joints or bones." },

  // ── Neuro, vestibular & breathing ──
  { category: "Neuro, vestibular & breathing", name: "Diaphragmatic (belly) breathing", details: "Lying or sitting, one hand on your belly. Breathe in through your nose so your belly rises, then breathe out slowly." },
  { category: "Neuro, vestibular & breathing", name: "Pursed-lip breathing", details: "Breathe in through your nose for two counts, then breathe out slowly through pursed lips for four counts." },
  { category: "Neuro, vestibular & breathing", name: "Gaze stabilization", details: "Hold a target at arm's length. Keep your eyes on it while slowly turning your head side to side. Stop if you feel too dizzy." },
  { category: "Neuro, vestibular & breathing", name: "Heel-to-shin coordination", details: "Lying on your back, slide one heel up and down along the opposite shin in a smooth, controlled motion." },
  { category: "Neuro, vestibular & breathing", name: "Pelvic floor contraction (Kegel)", details: "Gently tighten the muscles you would use to stop the flow of urine, hold, and relax fully. Do not hold your breath." },
  { category: "Neuro, vestibular & breathing", name: "Progressive muscle relaxation", details: "Tighten one muscle group for a few seconds, then release it fully. Work through your body from feet to head." },
];
