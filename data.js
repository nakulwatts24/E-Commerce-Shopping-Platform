// Product catalog data (12 categories, 240 products) and helpers
const $=s=>document.querySelector(s),R=n=>"₹"+n.toLocaleString("en-IN");

const CT=[
    ["Electronics","🎧",["Wireless Headphones","Bluetooth Speaker","Smartwatch","Power Bank 20000mAh","Gaming Mouse","Mechanical Keyboard","Wireless Earbuds","USB-C Hub","Webcam Full HD","Portable SSD 1TB"],["Boltix","SoundPeak","Voltra","Zenbyte"],[1000,9000]],
    ["Fashion","👕",["Cotton T-Shirt","Slim Fit Jeans","Kurta Set","Denim Jacket","Hooded Sweatshirt","Formal Shirt","Floral Dress","Chino Trousers","Silk Saree","Track Pants"],["UrbanLoom","Desi Thread","Kaftan Co","StyleHub"],[400,3500]],
    ["Home & Kitchen","🍳",["Non-stick Kadai","Pressure Cooker 5L","Mixer Grinder","Air Fryer","Electric Kettle","Dinner Set 24pc","Knife Set","Steel Water Bottle","Lunch Box Set","Induction Cooktop"],["CookWell","HomeEase","Rasoi","KitchenPro"],[300,6000]],
    ["Beauty & Personal Care","💄",["Vitamin C Serum","Face Wash","Sunscreen SPF50","Matte Lipstick","Hair Oil","Beard Trimmer","Moisturizer","Perfume 100ml","Herbal Shampoo","Kajal Pencil"],["GlowLeaf","Pure Veda","Aurelia","NaturaCare"],[150,2500]],
    ["Sports & Fitness","🏏",["Cricket Bat","Yoga Mat","Dumbbell Set","Football","Badminton Racket","Skipping Rope","Resistance Bands","Gym Gloves","Tennis Ball Pack","Sports Bottle"],["ProPlay","FitCore","Striker","ActiveX"],[200,5000]],
    ["Books","📚",["Web Development Handbook","Mastering Algorithms","Indian History Illustrated","Startup Playbook","Mindful Living Journal","Fiction Bestseller Pack","Aptitude Practice Book","Cooking Made Easy","Science for Curious Minds","Kids Story Collection"],["PageTurn","Bharat Books","Scholar Press","InkWell"],[150,1200]],
    ["Toys & Games","🧸",["Building Blocks Set","Remote Control Car","Plush Teddy Bear","Classic Board Game","Puzzle 500 Pieces","Doll House","Art & Craft Kit","Toy Train Set","Science Experiment Kit","Water Gun"],["FunZone","KidoJoy","PlayMate","Brightlings"],[200,3000]],
    ["Accessories","⌚",["Leather Wallet","Analog Watch","Sunglasses","Backpack 30L","Leather Belt","Phone Case","Laptop Sleeve","Baseball Cap","Woollen Scarf","Keychain Set"],["Trekker","Aviator","Carryall","Luxe & Co"],[200,4000]],
    ["Footwear","👟",["Running Shoes","Casual Sneakers","Formal Leather Shoes","Flip Flops","Everyday Sandals","Sports Sandals","Loafers","Slip-on Shoes","Trekking Boots","Kolhapuri Chappals"],["StrideX","Walkmate","Bata Lane","SoleCraft"],[300,4500]],
    ["Grocery & Daily Essentials","🛒",["Basmati Rice 5kg","Cold Pressed Oil 1L","Masala Tea 500g","Almonds 500g","Whole Wheat Atta 10kg","Honey 500g","Rolled Oats 1kg","Peanut Butter","Instant Coffee","Mixed Dry Fruits"],["FarmFresh","Annapurna","DailyGood","Kisan Select"],[100,1100]],
    ["Office Supplies","✏️",["Gel Pen Pack","A4 Notebook Set","Desk Organizer","Stapler Set","Whiteboard","Sticky Notes","Chair Cushion","Highlighter Set","File Folder Pack","LED Desk Lamp"],["WorkMate","PenCraft","DeskPro","Papyrus"],[60,2000]],
    ["Home Decor","🪴",["Wall Clock","Ceramic Vase","Scented Candles","Table Plant Pot","Wall Art Frame","Cushion Covers","Table Lamp","Macrame Wall Hanging","Photo Frame Set","Curtain Pair"],["Decorio","Casa Mia","Artisan Nest","Lumen"],[200,3500]]
];

const ic=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

const IC=[
    '<path d="M4 15v-3a8 8 0 0116 0v3M4 15h3v5H4zM17 15h3v5h-3z"/>',
    '<path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 01-8 0z"/>',
    '<path d="M4 10h16v8a2 2 0 01-2 2H6a2 2 0 01-2-2zM2 10h2M20 10h2M9 6c0-2 2-2 2-4M14 6c0-2 2-2 2-4"/>',
    '<path d="M9 21V12h6v9zM10 12V6l4-3v9"/>',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    '<path d="M4 4h6a2 2 0 012 2v14a2 2 0 00-2-2H4zM20 4h-6a2 2 0 00-2 2v14a2 2 0 012-2h6z"/>',
    '<path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
    '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6l1-4h4l1 4M9 18l1 4h4l1-4M12 10v3l2 1"/>',
    '<path d="M2 16v-4l5-1 3 3h5l7 2v3H2zM2 16h20"/>',
    '<path d="M3 9h18l-2 11H5zM8 9l3-6M16 9l-3-6"/>',
    '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
    '<path d="M7 14h10l-1 7H8zM12 14V8M12 10c-4 0-5-3-5-5 4 0 5 2 5 5zM12 12c3 0 5-2 5-4-3 0-5 1-5 4z"/>'
];

const IL=[
    '<path d="M22 58V50a28 28 0 0156 0v8" fill="none" stroke="var(--b)" stroke-width="6" stroke-linecap="round"/><rect x="14" y="54" width="18" height="30" rx="9" fill="var(--a)"/><rect x="68" y="54" width="18" height="30" rx="9" fill="var(--a)"/><rect x="26" y="60" width="6" height="18" rx="3" fill="var(--b)"/><rect x="68" y="60" width="6" height="18" rx="3" fill="var(--b)"/>',

    '<path d="M34 16l-22 12 8 16 10-5v43h40V39l10 5 8-16-22-12c-2 8-8 12-16 12s-14-4-16-12z" fill="var(--a)"/><path d="M34 16c2 8 8 12 16 12s14-4 16-12" fill="none" stroke="var(--b)" stroke-width="3"/>',

    '<rect x="20" y="40" width="60" height="44" rx="8" fill="var(--a)"/><rect x="16" y="34" width="68" height="10" rx="4" fill="var(--b)"/><rect x="40" y="26" width="20" height="8" rx="4" fill="var(--b)"/><rect x="6" y="48" width="14" height="6" rx="3" fill="var(--b)"/><rect x="80" y="48" width="14" height="6" rx="3" fill="var(--b)"/>',

    '<rect x="34" y="52" width="32" height="32" rx="4" fill="var(--b)"/><rect x="38" y="42" width="24" height="12" fill="#d1d5db"/><path d="M40 42V24l20-8v26z" fill="var(--a)"/>',

    '<circle cx="50" cy="50" r="34" fill="var(--a)"/><path d="M16 50h68M50 16c14 12 14 56 0 68M50 16c-14 12-14 56 0 68" fill="none" stroke="#fff" stroke-width="2.5" opacity=".85"/>',

    '<rect x="18" y="62" width="64" height="18" rx="2" fill="var(--b)"/><rect x="24" y="44" width="56" height="18" rx="2" fill="var(--a)"/><rect x="16" y="26" width="58" height="18" rx="2" fill="var(--b)"/><rect x="22" y="68" width="50" height="3" fill="#fff" opacity=".5"/>',

    '<path d="M50 18l30 16v32L50 82 20 66V34z" fill="var(--a)"/><path d="M50 50l30-16v32L50 82z" fill="var(--b)"/><path d="M50 50L20 34l30-16 30 16z" fill="#fff" opacity=".35"/>',

    '<rect x="38" y="6" width="24" height="84" rx="8" fill="var(--b)"/><circle cx="50" cy="50" r="25" fill="var(--a)"/><circle cx="50" cy="50" r="19" fill="#fff"/><path d="M50 50V37M50 50l9 5" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>',

    '<path d="M12 60c10 0 14-6 18-14l8 8c4 4 10 6 18 6h14c12 0 18 6 18 12v6H12z" fill="var(--a)"/><rect x="12" y="76" width="76" height="8" rx="4" fill="#f3f4f6"/><path d="M40 52l6-4M48 56l6-4" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',

    '<path d="M24 34h52l-4 52H28z" fill="var(--a)"/><path d="M38 34c0-14 24-14 24 0" fill="none" stroke="var(--b)" stroke-width="4"/><circle cx="50" cy="60" r="10" fill="#fff" opacity=".85"/>',

    '<path d="M20 78l4-14 40-40 10 10-40 40z" fill="var(--a)"/><path d="M20 78l4-14 10 10z" fill="#f5deb3"/><path d="M64 24l8-8 10 10-8 8z" fill="var(--b)"/>',

    '<path d="M34 60h32l-4 28H38z" fill="var(--b)"/><path d="M50 60V30" stroke="#15803d" stroke-width="3"/><path d="M50 46c-18 0-22-14-22-24 16 0 22 10 22 24zM50 40c14 0 22-10 22-20-14 0-22 8-22 20z" fill="#22a05a"/>'
];

// A broad second range keeps browsing useful beyond the first few cards.
const MORE=[
    ["Noise Cancelling Earphones","USB-C Charger 65W","4K Monitor","Ergonomic Mouse Pad","Laptop Stand","Wi-Fi Router AX3000","Smart Plug 4-Pack","Ring Light with Tripod","Graphics Tablet","HDMI Cable 2m"],
    ["Linen Casual Shirt","Cotton Polo T-Shirt","High-Rise Wide Leg Jeans","Printed Anarkali Suit","Lightweight Rain Jacket","Everyday Leggings","Embroidered Dupatta","Relaxed Fit Cargo Pants","Wool Blend Cardigan","Festive Kurta Jacket"],
    ["Cast Iron Frying Pan","Glass Storage Jar Set","Food Processor 800W","Hand Blender","Ceramic Mug Set","Bamboo Chopping Board","Digital Kitchen Scale","Cotton Bedsheet Set","Insulated Casserole","Reusable Silicone Bags"],
    ["Retinol Night Cream","Aloe Vera Gel","Gentle Cleansing Balm","Rose Water Toner","Nourishing Body Lotion","Argan Hair Serum","Electric Facial Brush","Mineral Sunscreen","Lip Balm Trio","Foot Care Cream"],
    ["Adjustable Kettlebell","Foam Roller","Resistance Tube Set","Table Tennis Paddle Set","Cycling Helmet","Agility Ladder","Ab Roller Wheel","Camping Sleeping Bag","Hiking Daypack","Pilates Ring"],
    ["Practical English Grammar","The Art of Clear Thinking","Personal Finance Guide","Indian Cooking Essentials","Travel Writing Collection","Physics Problem Workbook","Poetry Anthology","Children's Space Atlas","Product Design Basics","Classic Mystery Stories"],
    ["Magnetic Building Tiles","Wooden Shape Sorter","Family Trivia Cards","Mini Drone for Beginners","Watercolour Art Set","Jigsaw Puzzle 1000 Pieces","Remote Control Boat","Kids Gardening Kit","Strategy Board Game","Plush Animal Set"],
    ["Canvas Tote Bag","Minimalist Pendant Necklace","Travel Toiletry Kit","RFID Card Holder","Polarized Sports Sunglasses","Compact Umbrella","Laptop Backpack 20L","Stainless Steel Watch","Cotton Baseball Cap","Packing Cubes Set"],
    ["Walking Shoes","Trail Running Sneakers","Kids Velcro Trainers","Cushioned House Slippers","Block Heel Sandals","Lightweight Gym Shoes","Waterproof Hiking Shoes","Classic Canvas Shoes","Comfort Work Loafers","Strap Casual Sandals"],
    ["Organic Toor Dal 1kg","Extra Virgin Olive Oil","Jaggery Powder 500g","Quinoa 500g","Green Tea Bags 25pc","Raw Forest Honey 250g","Chia Seeds 250g","Multigrain Breakfast Cereal","Coconut Oil 1L","Roasted Makhana 200g"],
    ["Spiral Notebook 3-Pack","Wireless Presenter Remote","Rechargeable Desk Fan","Premium Ball Pen Set","Laptop Privacy Screen","Cable Management Kit","Document Scanner Stand","Ergonomic Foot Rest","Planner and Task Pad","USB Desk Microphone"],
    ["Indoor Ceramic Planter","LED String Lights 10m","Decorative Mirror 40cm","Cotton Cushion Insert","Handwoven Table Runner","Minimalist Wall Shelf","Reed Diffuser Set","Terracotta Hanging Pot","Abstract Canvas Print","Woven Storage Basket"]
];
CT.forEach((c,i)=>c[2].push(...MORE[i]));

CT.forEach((c,i)=>c[1]=`<svg viewBox="0 0 100 100"><ellipse cx="50" cy="90" rx="30" ry="4" fill="#000" opacity=".12"/>${IL[i]}</svg>`);

const pv=p=>{
    const h=(p.id*137)%360;
    return `--a:hsl(${h} 62% 50%);--b:hsl(${h} 62% 30%);--bgi:hsl(${h} 40% 93%)`
};

const COL=["#fde2d3","#dbeafe","#dcfce7","#fce7f3","#fef3c7","#e0e7ff","#ccfbf1","#fee2e2","#ede9fe","#ecfccb","#cffafe","#fae8ff"];

let sd=7;

const rn=()=>(sd=(sd*9301+49297)%233280)/233280;

const P=[];

CT.forEach((c,ci)=>c[2].forEach((n,i)=>{
    const b=c[3][i%4],d=[0,0,10,15,20,25,30,40][Math.floor(rn()*8)],
    pr=Math.round((c[4][0]+rn()*(c[4][1]-c[4][0]))/10)*10-1,o=d?Math.round(pr/(1-d/100)):pr;

    P.push({
        id:P.length+1,
        name:b+" "+n,
        brand:b,
        cat:ci,
        price:pr,
        orig:o,
        disc:Math.round((1-pr/o)*100),
        rating:+(3.4+rn()*1.6).toFixed(1),
        rev:Math.floor(20+rn()*900),
        stock:rn()<.06?0:Math.floor(25+rn()*476),
        tags:[c[0].split(" ")[0].toLowerCase(),n.split(" ")[0].toLowerCase(),"india"],
        desc:`${n} from ${b}. A reliable ${c[0].toLowerCase()} pick with quality materials, great value and fast delivery across India.`,
        specs:{
            Brand:b,
            Category:c[0],
            Warranty:["6 months","1 year","2 years"][i%3],
            "Country of origin":"India",
            Material:["Premium","Eco-friendly","Durable","Lightweight"][i%4]
        }
    })
}));
