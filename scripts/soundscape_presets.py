"""The presets of every Soundscape: four ways to hear each recording, besides Natural.

Each preset is (title, note, recipe). js/sound-fx.js explains the recipe and plays it.
scripts/add_soundscapes.py writes them to music.json; scripts/level_presets.js then measures each
one in a browser and sets its `trim`, so that every preset is as loud as the recording itself.

Keep them believable. H found the first set "janky": steep filters, ringing boosts, heavy echo and
pulsing volume. So every recipe is built from the few gentle shapes below: wide shelves that take
treble away the way a wall or distance does, a little room, boosts of 3 dB at most, no pulsing.
"""


def L(hz, db): return ["lowshelf", hz, db]
def H(hz, db): return ["highshelf", hz, db]
def P(hz, db, q=0.5): return ["peaking", hz, db, q]


def window(**more):  return {"eq": [L(160, -2), H(900, -5), H(2800, -7)], "width": 0.9, **more}              # thin glass or canvas
def wall(**more):    return {"eq": [L(140, -3), H(450, -6), H(1300, -8), H(3500, -8)], "width": 0.8, **more}   # a closed door
def deep(**more):    return {"eq": [L(120, -3), H(300, -6), H(800, -9), H(2400, -10)], "width": 0.7, **more}   # thick walls
def soft(**more):    return {"eq": [H(1400, -4), H(4000, -6)], **more}                                         # edges taken off
def mellow(**more): return {"eq": [L(180, -3), H(450, -5), H(1800, -7)], **more}                              # the same for low, rumbling sounds
def warm(**more):    return {"eq": [L(260, 2), H(1800, -6), H(5000, -4)], **more}                              # rounder and closer
def clear(**more):   return {"eq": [L(350, -6), H(3500, 2)], "hp": 90, "width": 1.1, **more}                   # lighter, no rumble
def light(**more):   return {"eq": [L(500, -9)], "hp": 140, **more}                                            # lighter still, no treble boost
def far(**more):     return {"eq": [L(200, -3), H(1800, -5), H(5000, -6)], "room": "wood", "wet": 0.24, **more}
def room(**more):    return {"eq": [L(180, -2), H(3000, -5)], "room": "room", "wet": 0.24, **more}
def timber(**more):  return {"eq": [L(160, -2), H(2200, -6)], "room": "wood", "wet": 0.26, **more}
def hall(**more):    return {"eq": [L(180, -3), H(2800, -5)], "room": "hall", "wet": 0.26, **more}
def stone(**more):   return {"eq": [L(180, -4), H(2200, -6)], "room": "cave", "wet": 0.24, **more}
def cover(**more):   return {"eq": [L(200, -2), P(1000, 3), H(4500, -5)], **more}                              # fuller where voices sit
def hush(**more):    return {"eq": [P(1500, -6), H(5000, -4)], **more}                                         # speech pulled back


PRESETS = {
    # ── Rain ──
    "color-pink-rain": [
        ("Under the canopy", "Dry beneath thick leaves, rain above", far()),
        ("Tea house", "Heard through a paper screen", window()),
        ("Bright leaves", "Every drop a little clearer", clear()),
        ("Drowsy drizzle", "Soft and low, for winding down", wall()),
    ],
    "scape-attic-window": [
        ("Under the duvet", "Warm, dim and far away", deep()),
        ("Window ajar", "Cool air and crisp drops", clear()),
        ("Down the stairs", "Rain from the floor above", wall(room="wood", wet=0.2)),
        ("Reading nook", "Close, with the edge taken off", warm()),
    ],
    "scape-umbrella-walk": [
        ("Hood up", "Muffled and close to your ears", window(width=0.7)),
        ("Hard pavement", "Lighter drops, less rumble", clear()),
        ("Under the bridge", "Drops echoing off old stone", hall()),
        ("Slow stroll", "Softer taps all around", soft()),
    ],
    "scape-steady-rain": [
        ("Behind the glass", "A closed window between you and the rain", window()),
        ("Covered terrace", "Under a roof, with a little echo", timber()),
        ("Voice blanket", "Fuller where people talk, to cover chatter", cover()),
        ("Next room", "Low and even, for long reading", deep()),
    ],
    "scape-tent-rain": [
        ("Deep in the sleeping bag", "Only the low patter gets through", deep()),
        ("Tight canvas", "Crisp taps right above you", clear()),
        ("Big canvas hall", "The same rain on a much larger tent", hall()),
        ("Soft canvas", "Rounder, gentler taps", soft()),
    ],
    "scape-rainy-drive": [
        ("Back seat nap", "All the sharp detail gone", deep()),
        ("Parked up", "Less road, more rain on the roof", clear()),
        ("Heater on", "Warm, round and close", warm()),
        ("Following a friend", "The rain set a little further back", far(room="room")),
    ],
    "scape-porch-downpour": [
        ("Screen door", "The downpour from just inside", window()),
        ("Behind thick walls", "A soft, steady roar", deep()),
        ("Chatter cover", "Strong where voices sit", cover()),
        ("Barn door", "Wooden echo, treble tamed", timber()),
    ],
    # ── Storms & snow ──
    "scape-distant-thunder": [
        ("Beyond the hills", "Everything further away", far()),
        ("Safe in the cellar", "Stone walls and a dim rumble", deep(room="cave", wet=0.18)),
        ("Rain in front", "Thunder eased, drops kept", light()),
        ("Old farmhouse", "Creaky wooden warmth", timber()),
    ],
    "scape-summer-storm": [
        ("Shutters closed", "The storm kept well outside", wall()),
        ("Hotel balcony", "Open and airy, less rumble", clear()),
        ("Cozy armchair", "Warm, with the treble rounded off", warm()),
        ("Moving away", "The same storm, one valley over", far()),
    ],
    "scape-snowstorm": [
        ("Igloo", "Packed snow all around you", deep()),
        ("Mountain hut", "Timber walls against the gale", timber()),
        ("Scarf over your ears", "The bite taken out of the wind", mellow()),
        ("Across the valley", "A storm that stays over there", far()),
    ],
    "scape-winter-window": [
        ("By the radiator", "Warm inside, winter outside", warm()),
        ("Fresh powder", "Lighter, with the rumble removed", light()),
        ("Snowed in", "Hushed and heavy", deep()),
        ("Empty chapel", "Cold air in a tall room", hall()),
    ],
    # ── Ocean ──
    "scape-ocean-tide": [
        ("Over the dunes", "The sea from behind the sand", wall()),
        ("Barefoot at the edge", "Foam and fizz at your toes", clear()),
        ("Long empty beach", "Waves breaking further out", far()),
        ("Beach hut", "Waves through wooden slats", timber()),
    ],
    "scape-night-shore": [
        ("Balcony doors shut", "A sleepy hush behind glass", wall()),
        ("Moonlit walk", "Clearer waves, wide open", clear()),
        ("Lighthouse stairs", "Surf rising through a stone tower", stone()),
        ("Slow breathing", "Rounded waves to unwind to", warm()),
    ],
    "scape-pebble-cove": [
        ("Sea cave", "Pebbles rolling in the dark", stone()),
        ("Clifftop", "The same cove from far above", far()),
        ("Rattling stones", "More pebbles, less roar", light()),
        ("Harbor wall", "Lower, rounder, less splash", warm()),
    ],
    "scape-gull-bay": [
        ("Gulls far off", "Waves first, birds in the distance", far()),
        ("Fishing shack", "Salt air through thin walls", timber()),
        ("Bright morning", "Crisp and wide awake", clear()),
        ("Deck chair doze", "Soft surf with your eyes shut", wall()),
    ],
    "scape-quiet-harbor": [
        ("Cabin hatch closed", "Dull knocks and low water", wall()),
        ("Fog bank", "Distant and blurred", far(room="hall")),
        ("Clear water", "Lapping up close", clear()),
        ("Gentle swell", "Warm and slow, side of the quay", warm()),
    ],
    "scape-below-deck": [
        ("Bunk by the hull", "Water just the other side of the wood", wall()),
        ("Open hatch", "Lighter, with more air", light()),
        ("Captain's cabin", "A bigger, woodier room", timber()),
        ("Calm crossing", "Knocks softened", soft()),
    ],
    "scape-underwater": [
        ("Deep dive", "Down where only the lows travel", deep()),
        ("Just below the surface", "More light, more movement", light()),
        ("Flooded cave", "Slow, dark echoes", stone()),
        ("Drifting", "Weightless in wide open water", hall()),
    ],
    # ── Rivers & lakes ──
    "scape-mountain-stream": [
        ("Cabin by the stream", "Running water beyond a log wall", wall(room="wood", wet=0.18)),
        ("Meltwater", "Bright, cold and clear", clear()),
        ("Mossy stones", "Warm and rounded, no sparkle", warm()),
        ("Canyon", "The stream between high walls", stone()),
    ],
    "scape-forest-brook": [
        ("Behind the ferns", "A trickle with the edges softened", soft()),
        ("Garden gate", "The brook at the end of the path", far()),
        ("Clear trickle", "Only the lightest water", light()),
        ("Footbridge", "Water passing underneath you", timber()),
    ],
    "scape-thawing-creek": [
        ("Under the ice", "Dim, slow and blue", wall()),
        ("First thaw", "Fresh drops, brighter flow", clear()),
        ("Woollen hat", "Winter water, ears covered", window(width=0.7)),
        ("Ice cavern", "Cool, quiet echoes", hall()),
    ],
    "color-blue-glass": [
        ("Boathouse", "Small waves under a wooden floor", timber()),
        ("Far shore", "Barely there, for deep thinking", deep()),
        ("Sparkling", "Sunlight on the ripples", clear()),
        ("Hammock", "Lazy and warm beside the water", warm()),
    ],
    "scape-waterfall": [
        ("Behind the falls", "Inside the cave, looking out", stone()),
        ("Down the trail", "A soft roar through the trees", wall()),
        ("Mist on your face", "Fine spray, very little rumble", light()),
        ("Conversation cover", "A fuller wall of water over voices", cover()),
    ],
    "scape-garden-fountain": [
        ("Courtyard", "Water between four walls", hall()),
        ("From the study", "Through a half-open window", window()),
        ("Fine spray", "Light drops, no low splash", light()),
        ("Stone basin", "Deeper splashes, no fizz", warm()),
    ],
    "scape-lake-kayak": [
        ("Lying in the hull", "Water tapping under your back", wall()),
        ("Mirror lake", "Crisp paddle strokes, open air", clear()),
        ("Reed bed", "Close, soft and sheltered", soft()),
        ("Under the cliff", "Strokes echoing off the rock", stone()),
    ],
    # ── Forest & birds ──
    "scape-forest-morning": [
        ("Birds in the distance", "Song set further back", far()),
        ("Bedroom window", "A quiet morning heard from indoors", window()),
        ("Clearing", "Open and bright, no rumble", light()),
        ("Mellow morning", "Birdsong without the sharp edge", soft()),
    ],
    "scape-dawn-chorus": [
        ("Curtains drawn", "Birdsong softened by fabric", window()),
        ("Woodland edge", "The chorus from further away", far()),
        ("First light", "Clean and clear, no hum", light()),
        ("Cathedral of trees", "Tall, slow echoes", hall()),
    ],
    "scape-old-trees": [
        ("Garden shed", "The birds from inside, door shut", window(room="wood", wet=0.18)),
        ("Across the lawn", "Faint and further off", far()),
        ("Top branches", "Light, airy and high up", light()),
        ("Siesta", "Warm, low and lazy", warm()),
    ],
    "scape-rainforest": [
        ("Mosquito net", "The jungle, one soft layer away", soft()),
        ("Stilt house", "Wooden floor, green below", timber()),
        ("Treetops", "High, bright and spread out", light()),
        ("Deep undergrowth", "Dense and dim", window()),
    ],
    # ── Wind ──
    "color-white-air": [
        ("Double glazing", "Only the body of the wind remains", wall()),
        ("Rustling crown", "Leaves up high, no rumble", light()),
        ("Down in the valley", "The breeze a long way off", far()),
        ("Garden room", "Trees outside, a calm room inside", window()),
    ],
    "scape-mountain-pines": [
        ("Ranger's hut", "Pines beyond a timber wall", wall(room="wood", wet=0.2)),
        ("On the ridge", "Lighter, higher mountain air", light()),
        ("Valley floor", "The deep breath of the forest", deep()),
        ("Soft needles", "The hiss gently rounded", mellow()),
    ],
    "scape-tall-grass": [
        ("Lying down in it", "Sheltered from the gusts", warm()),
        ("Dry stalks", "Papery rustle, no low wind", light()),
        ("Farmhouse kitchen", "Fields beyond an open door", window(room="room", wet=0.18)),
        ("Far field", "Wind crossing the next hill", far()),
    ],
    "scape-old-house-wind": [
        ("Under the blankets", "A faint, low breath", deep()),
        ("Up in the attic", "Draughts between the rafters", timber()),
        ("Long corridor", "Wind at the far end of the hall", hall()),
        ("Thin air", "The low rumble taken away", light()),
    ],
    "scape-wind-chimes": [
        ("Two gardens away", "Chimes as a distant hint", far(room="hall")),
        ("Behind the blinds", "Soft tones, no sharp strikes", window()),
        ("Temple porch", "Long tails in still air", stone()),
        ("Felt strikers", "Each note a little rounder", soft()),
    ],
    # ── Night ──
    "scape-cricket-night": [
        ("Window cracked open", "Summer night from your desk", window()),
        ("Far meadow", "A soft shimmer on the horizon", far()),
        ("Porch swing", "The sharpest chirps eased", soft()),
        ("Low hum", "The night with little chirp left", wall()),
    ],
    "scape-frog-pond": [
        ("Other side of the hill", "A distant, friendly murmur", far()),
        ("Bungalow", "Frogs beyond thin walls", window()),
        ("Reeds", "Close to the water's edge", clear()),
        ("Lullaby", "Rounded and drowsy", warm()),
    ],
    "scape-owl-woods": [
        ("Tent flap closed", "Dim woods, soft calls", window()),
        ("Deep forest", "Calls echoing between the trunks", hall()),
        ("Clear night", "Sharp stars, crisp air", clear()),
        ("Embers low", "Warm and hushed", warm()),
    ],
    "scape-jungle-night": [
        ("Mosquito net", "Insects, one soft layer away", soft()),
        ("River lodge", "Wooden rooms above the water", timber()),
        ("Moonlit canopy", "High overhead, no rumble", light()),
        ("Heavy air", "Slow, humid and low", window()),
    ],
    # ── Fire & cabin ──
    "color-brown-earth": [
        ("Loft bed", "Fire below, rain above, both soft", wall()),
        ("Closer to the fire", "Crackle up front, less rumble", clear()),
        ("Stone cottage", "Thick walls and a gentle echo", hall()),
        ("Nodding off", "Deep, dark and slow", deep()),
    ],
    "scape-campfire-glow": [
        ("From inside the tent", "The fire through canvas", window()),
        ("Soft crackle", "The sharp pops smoothed away", mellow()),
        ("Canyon camp", "Snaps answered by the rock", stone()),
        ("Late embers", "A low, sleepy glow", deep()),
    ],
    "scape-wood-stove": [
        ("Stove door shut", "Muted ticks behind iron", wall()),
        ("Armchair distance", "Across a small, warm room", room()),
        ("Dry kindling", "Bright, busy crackle", clear()),
        ("Woollen socks", "Everything rounder and closer", warm()),
    ],
    "scape-hearth": [
        ("Great hall", "A fire in a very large room", hall()),
        ("Wool blanket", "Heavy, warm and close", wall()),
        ("Crackle only", "Snaps and ticks, little roar", light()),
        ("Behind the screen", "Pops softened, glow kept", soft()),
    ],
    # ── Cafés ──
    "scape-corner-cafe": [
        ("Muffled chatter", "Voices with no words to follow", deep()),
        ("Quiet corner table", "The room set back behind you", far()),
        ("Headphones on", "Just enough company", window(width=0.7)),
        ("Less talk", "Voices pulled back, cups kept", hush()),
    ],
    "scape-busy-bistro": [
        ("Upstairs from it all", "A warm hum through the floor", deep()),
        ("Coat over your ears", "Lively, with the clatter softened", window()),
        ("High ceilings", "Voices melting into the room", hall()),
        ("Less talk", "Voices pulled back, plates kept", hush()),
    ],
    "scape-village-pub": [
        ("Snug", "A small wooden room off the bar", timber()),
        ("Muffled chatter", "Good company, no conversation", deep()),
        ("Beer garden", "The pub behind you, air above", light()),
        ("Last orders", "Low and winding down", warm()),
    ],
    # ── Study rooms ──
    "scape-reading-room": [
        ("Deep in the stacks", "Rows of books soak it all up", wall()),
        ("Domed reading room", "Every small sound floats", hall()),
        ("Thick carpet", "Chairs and footsteps rounded off", soft()),
        ("Open windows", "Airier, without the low hum", light()),
    ],
    "scape-old-bookshop": [
        ("Back room", "Among the boxes, door ajar", window(room="room", wet=0.18)),
        ("Old floorboards", "Wood all around you", timber()),
        ("Muffled voices", "People, but never words", deep()),
        ("Sunlit front window", "Lighter and more open", light()),
    ],
    "scape-late-typing": [
        ("Desk across the room", "Someone else is working too", room()),
        ("Soft keys", "The clack taken out", soft()),
        ("Muffled through the wall", "A faint, busy patter", wall()),
        ("Big library", "Keys in a tall, quiet space", hall()),
    ],
    "scape-pencil-paper": [
        ("Exam hall", "Quiet strokes in a big room", hall()),
        ("Soft lead", "Darker, smoother lines", soft()),
        ("Fine point", "Light and precise", light()),
        ("Next desk over", "Just out of sight", room()),
    ],
    "scape-old-clock": [
        ("Down the hallway", "Slow ticks, softly echoed", hall()),
        ("Under the pillow", "A muffled heartbeat", deep()),
        ("Wooden case", "Rounder and deeper", warm()),
        ("Next room", "The tick through an open door", window(room="room", wet=0.18)),
    ],
    "scape-open-office": [
        ("Meeting room door shut", "The office, one wall away", wall()),
        ("Speech blur", "Voices eased into the background", hush()),
        ("Early shift", "Bigger room, fewer details", hall()),
        ("Carpet tiles", "Clicks and clatter rounded off", soft()),
    ],
    "scape-museum-hall": [
        ("Side gallery", "Footsteps from the next room", wall(room="hall", wet=0.2)),
        ("Marble", "Long, cool reflections", stone()),
        ("After closing", "Almost nobody left", deep()),
        ("Bench in the corner", "Softer and calmer", soft()),
    ],
    # ── Trains, planes & roads ──
    "scape-night-train": [
        ("Top bunk", "Deep rhythm, curtains closed", deep()),
        ("Dining car", "Lighter, with a bit of room", light(room="room", wet=0.18)),
        ("Quiet carriage", "Rails heard through the doors", wall()),
        ("Smoother rails", "The deep rumble eased", light(eq=[L(300, -8), H(2500, -4)])),
    ],
    "scape-steam-railway": [
        ("Velvet compartment", "Soft seats, door closed", window()),
        ("Open window", "Fresh air and lighter wheels", clear()),
        ("Down in the valley", "The train passing far away", far(room="hall")),
        ("Wooden carriage", "Knocks, creaks and warmth", timber()),
    ],
    "scape-window-seat": [
        ("Noise-cancelling", "The deep engine drone taken down", light(eq=[L(300, -10), H(2500, -5)])),
        ("Over the ocean", "Deep, steady and endless", wall()),
        ("Blanket and pillow", "The hiss softened", mellow()),
        ("Voice cover", "Fills in where people talk", cover()),
    ],
    "scape-night-drive": [
        ("Asleep in the back", "All hum, no road noise", deep()),
        ("Lighter road", "Less rumble under the seat", light()),
        ("Well-built car", "The road kept outside", window()),
        ("Smooth asphalt", "The tyre hiss rounded off", mellow()),
    ],
    "scape-ferry-crossing": [
        ("Car deck", "Steel walls all around", hall()),
        ("Lounge seats", "The engine under a carpet", deep()),
        ("Out on deck", "Wake and wind, less engine", light()),
        ("Cabin door shut", "The crossing from your bunk", wall()),
    ],
    "scape-city-metro": [
        ("Eyes closed", "The ride without the rattle", wall()),
        ("End of the platform", "Trains deep in the tunnel", stone()),
        ("Headphones on", "Just a soft layer of city", window(width=0.7)),
        ("Newer train", "Smoother, with less rumble", light(eq=[L(300, -7), H(3000, -4)])),
    ],
    # ── City ──
    "scape-sunday-park": [
        ("Far bench", "The park at arm's length", far()),
        ("Flat across the road", "Through a closed window", wall()),
        ("Birdsong first", "Lighter sounds, less city", light()),
        ("Picnic nap", "Warm, soft and hazy", warm()),
    ],
    "scape-city-rooftop": [
        ("Penthouse glass", "The city as a low hum", deep()),
        ("Water tower", "Streets echoing upward", hall()),
        ("Night air", "Thinner and higher", light()),
        ("4 a.m.", "Everything softer and slower", mellow()),
    ],
    "scape-lantern-street": [
        ("Noodle bar", "The street from a warm counter", window(room="wood", wet=0.18)),
        ("Third floor", "The street, a few floors below you", wall()),
        ("Side alley", "Echoes between narrow walls", hall()),
        ("Street level", "Crisp, close and awake", clear()),
    ],
    "scape-street-market": [
        ("Balcony above", "All the life, none of the words", wall()),
        ("Covered arcade", "Voices under an old roof", hall()),
        ("Shutter half down", "From inside a small shop", window(room="room", wet=0.18)),
        ("Less talk", "Voices pulled back", hush()),
    ],
    "scape-station-hall": [
        ("Waiting room", "The hall behind a door", wall()),
        ("Vaulted roof", "Everything turns into echo", stone()),
        ("Speech blur", "Voices eased into the hall", hush()),
        ("Ticket kiosk", "Snug behind the counter", window(width=0.7)),
    ],
    # ── Home & steady hum ──
    "scape-bedroom-fan": [
        ("Fan down the hall", "A faint, even whirr", wall(room="wood", wet=0.18)),
        ("On low", "Darker and softer", deep()),
        ("Breezy", "More air, less motor", light()),
        ("Voice cover", "Fuller where people talk", cover()),
    ],
    "scape-cool-air": [
        ("Hotel room", "Soft carpet, thick curtains", window()),
        ("Voice cover", "Dense and even over chatter", cover()),
        ("Vent above", "Mostly air", light()),
        ("Basement plant", "The machine two floors down", deep()),
    ],
    "scape-laundry-day": [
        ("Kitchen door closed", "Slow turns in another room", wall()),
        ("Laundromat", "Tiles and a row of machines", hall()),
        ("Lighter load", "Less motor and rumble", light()),
        ("Downstairs neighbor", "A distant, steady tumble", deep()),
    ],
    "scape-sleepy-cat": [
        ("On your lap", "A deep, close rumble", warm()),
        ("End of the bed", "Soft and a little further off", room()),
        ("Under the blanket", "Snug and muffled", wall()),
        ("Light sleeper", "More breath, less rumble", light()),
    ],
}

for _id, _list in PRESETS.items():
    assert len(_list) == 4 and len({p[0] for p in _list}) == 4, _id
    assert len({str(p[2]) for p in _list}) == 4, _id
