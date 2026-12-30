/**
 * Where a golfer flies and stays for a course, read off the course's town and address.
 *
 * A partner's course (Deemples) often names a small town ("Alor Gajah"), a province
 * ("Pathumthani") or no town at all, so looking its town up as an airport finds nothing, or the
 * wrong place ("Pekan" is also the start of Pekanbaru, in Indonesia). Instead each course is matched
 * against the places below, the most particular first, and flies to the airport that serves that
 * area: one with flights from abroad, so the search it opens has fares. A course that matches none
 * of them is offered no flight rather than a guess.
 *
 * The match also says which country the course is really in. Deemples files its Batam and Bintan
 * courses under Malaysia, but their addresses end in "Indonesia", and that is where the golfer
 * flies to and stays.
 */

export interface TripAirport {
    code:        string;
    /** The city the airport is named for, as the flight search shows it: "Kuala Lumpur (KUL)". */
    city:        string;
    /** The airport's own name, for its photo. */
    name:        string;
    countryCode: string;
}

export interface TripPlace {
    /** The airport for the area, or null where a flight is not worth offering. */
    airport:     TripAirport | null;
    /** The area's main town, a last place to look for hotels when the course's own town has none. */
    town:        string;
    /** Where the hotel search names the area: its main town, or the resort area hotels list under. */
    stay:        string;
    /** True where the last stretch from the airport is by ferry (Bintan, from Singapore). */
    ferry:       boolean;
    countryCode: string;
    /** The country's name in English, where it differs from what the course says. */
    country:     string;
}

interface Area {
    /** Lower-case words that name the area in a town or address, without accents. */
    keys:    string[];
    cc:      string;
    town:    string;
    airport: string | null;
    /** A town that flies elsewhere than the area around it: looked for anywhere, before anything else. */
    first?:  true;
    /** The name hotels list the area under, where it is not `town` ("Lagoi" for Bintan's resorts). */
    stay?:   string;
    /** The airport is across the water, and the trip ends on a ferry. */
    ferry?:  true;
}

const AIRPORTS: Record<string, Omit<TripAirport, 'code'>> = {
    KUL: { city: 'Kuala Lumpur', name: 'Kuala Lumpur International Airport', countryCode: 'MY' },
    JHB: { city: 'Johor Bahru', name: 'Senai International Airport', countryCode: 'MY' },
    PEN: { city: 'Penang', name: 'Penang International Airport', countryCode: 'MY' },
    LGK: { city: 'Langkawi', name: 'Langkawi International Airport', countryCode: 'MY' },
    KUA: { city: 'Kuantan', name: 'Sultan Haji Ahmad Shah Airport', countryCode: 'MY' },
    TGG: { city: 'Kuala Terengganu', name: 'Sultan Mahmud Airport', countryCode: 'MY' },
    KBR: { city: 'Kota Bharu', name: 'Sultan Ismail Petra Airport', countryCode: 'MY' },
    BKI: { city: 'Kota Kinabalu', name: 'Kota Kinabalu International Airport', countryCode: 'MY' },
    TWU: { city: 'Tawau', name: 'Tawau Airport', countryCode: 'MY' },
    KCH: { city: 'Kuching', name: 'Kuching International Airport', countryCode: 'MY' },
    SIN: { city: 'Singapore', name: 'Singapore Changi Airport', countryCode: 'SG' },
    BWN: { city: 'Bandar Seri Begawan', name: 'Brunei International Airport', countryCode: 'BN' },
    BTH: { city: 'Batam', name: 'Hang Nadim International Airport', countryCode: 'ID' },
    SUB: { city: 'Surabaya', name: 'Juanda International Airport', countryCode: 'ID' },
    BKK: { city: 'Bangkok', name: 'Suvarnabhumi Airport', countryCode: 'TH' },
    HKT: { city: 'Phuket', name: 'Phuket International Airport', countryCode: 'TH' },
    KBV: { city: 'Krabi', name: 'Krabi International Airport', countryCode: 'TH' },
    USM: { city: 'Koh Samui', name: 'Samui International Airport', countryCode: 'TH' },
    CNX: { city: 'Chiang Mai', name: 'Chiang Mai International Airport', countryCode: 'TH' },
    KKC: { city: 'Khon Kaen', name: 'Khon Kaen Airport', countryCode: 'TH' },
    HAN: { city: 'Hanoi', name: 'Noi Bai International Airport', countryCode: 'VN' },
    HPH: { city: 'Hai Phong', name: 'Cat Bi International Airport', countryCode: 'VN' },
    DAD: { city: 'Da Nang', name: 'Da Nang International Airport', countryCode: 'VN' },
    HUI: { city: 'Hue', name: 'Phu Bai International Airport', countryCode: 'VN' },
    CXR: { city: 'Nha Trang', name: 'Cam Ranh International Airport', countryCode: 'VN' },
    DLI: { city: 'Da Lat', name: 'Lien Khuong Airport', countryCode: 'VN' },
    SGN: { city: 'Ho Chi Minh City', name: 'Tan Son Nhat International Airport', countryCode: 'VN' },
    PQC: { city: 'Phu Quoc', name: 'Phu Quoc International Airport', countryCode: 'VN' },
};

/**
 * The most particular first. The towns marked `first` are looked for in the whole address before
 * anything else, so Langkawi flies to Langkawi and not to Penang with the rest of Kedah, and Phan
 * Thiet to Ho Chi Minh City although its address now names Lam Dong. The rest are looked for in the
 * course's own town, then in its address, in this order.
 */
const AREAS: Area[] = [
    // Towns that fly elsewhere than the state or province around them.
    { keys: ['langkawi'], cc: 'MY', town: 'Langkawi', airport: 'LGK', first: true },
    { keys: ['tawau', 'kunak'], cc: 'MY', town: 'Tawau', airport: 'TWU', first: true },
    { keys: ['kemaman', 'kijal'], cc: 'MY', town: 'Kuantan', airport: 'KUA', first: true },
    { keys: ['kuala kangsar'], cc: 'MY', town: 'Ipoh', airport: 'PEN', first: true },
    { keys: ['tangkak'], cc: 'MY', town: 'Melaka', airport: 'KUL', first: true },
    { keys: ['phu quoc'], cc: 'VN', town: 'Phu Quoc', airport: 'PQC', first: true },
    { keys: ['phan thiet'], cc: 'VN', town: 'Phan Thiet', airport: 'SGN', first: true },
    { keys: ['duc hue'], cc: 'VN', town: 'Ho Chi Minh City', airport: 'SGN', first: true },
    { keys: ['lang co'], cc: 'VN', town: 'Da Nang', airport: 'DAD', first: true },
    // Malaysia: states and the towns around them.
    {
        keys: [
            'kuala lumpur', 'wilayah persekutuan', 'selangor', 'putrajaya', 'petaling jaya', 'shah alam', 'subang',
            'cheras', 'kajang', 'sepang', 'rawang', 'serdang', 'seri kembangan', 'sungai buloh', 'ampang', 'port klang',
            'klang', 'carey island', 'bangi',
        ],
        cc: 'MY', town: 'Kuala Lumpur', airport: 'KUL',
    },
    { keys: ['negeri sembilan', 'seremban', 'nilai', 'port dickson', 'mantin', 'gemas', 'seri menanti'], cc: 'MY', town: 'Seremban', airport: 'KUL' },
    { keys: ['melaka', 'malacca', 'alor gajah', 'ayer keroh', 'bukit katil', 'bemban'], cc: 'MY', town: 'Melaka', airport: 'KUL' },
    { keys: ['genting', 'bentong', 'bukit tinggi'], cc: 'MY', town: 'Genting Highlands', airport: 'KUL' },
    { keys: ['cameron highland', 'tanah rata', 'brinchang'], cc: 'MY', town: 'Cameron Highlands', airport: 'KUL' },
    { keys: ['perak', 'ipoh', 'batu gajah', 'lumut', 'teluk intan'], cc: 'MY', town: 'Ipoh', airport: 'KUL' },
    {
        keys: [
            'johor bahru', 'johor', 'iskandar puteri', 'nusajaya', 'gelang patah', 'senai', 'kulaijaya', 'kulai',
            'pasir gudang', 'kota tinggi', 'desaru', 'pontian', 'layang layang', 'kluang', 'batu pahat',
        ],
        cc: 'MY', town: 'Johor Bahru', airport: 'JHB',
    },
    // After Johor: "Pekan" is also a word in Johor addresses (Pekan Penerok).
    { keys: ['kuantan', 'pekan', 'rompin', 'pahang'], cc: 'MY', town: 'Kuantan', airport: 'KUA' },
    {
        keys: [
            'pulau pinang', 'penang', 'george town', 'bayan lepas', 'kepala batas', 'sungai jawi', 'seberang perai',
            'kedah', 'kulim', 'sungai petani', 'bedong', 'alor setar', 'jitra', 'sintok', 'karangan', 'perlis', 'kangar',
        ],
        cc: 'MY', town: 'Penang', airport: 'PEN',
    },
    { keys: ['terengganu', 'dungun', 'jerteh'], cc: 'MY', town: 'Kuala Terengganu', airport: 'TGG' },
    { keys: ['kelantan', 'kota bharu', 'pengkalan chepa'], cc: 'MY', town: 'Kota Bharu', airport: 'KBR' },
    { keys: ['sabah', 'kota kinabalu', 'tuaran', 'bongawan', 'keningau', 'kudat', 'penampang'], cc: 'MY', town: 'Kota Kinabalu', airport: 'BKI' },
    { keys: ['sarawak', 'kuching'], cc: 'MY', town: 'Kuching', airport: 'KCH' },

    // Singapore and Brunei.
    { keys: ['singapore'], cc: 'SG', town: 'Singapore', airport: 'SIN' },
    { keys: ['brunei'], cc: 'BN', town: 'Bandar Seri Begawan', airport: 'BWN' },

    // Indonesia. Bintan's own airport has few flights; golfers reach it by ferry from Singapore, which
    // is in another country, so no flight is offered rather than one that sends them the wrong way.
    { keys: ['batam'], cc: 'ID', town: 'Batam', airport: 'BTH' },
    // No airlines fly into Bintan's resorts: golfers fly to Singapore and take the ferry across.
    { keys: ['bintan', 'lagoi'], cc: 'ID', town: 'Bintan', airport: 'SIN', ferry: true, stay: 'Lagoi' },
    { keys: ['surabaya', 'jawa timur'], cc: 'ID', town: 'Surabaya', airport: 'SUB' },

    // Thailand: the resort islands and the north first, then the provinces around Bangkok.
    { keys: ['phuket', 'phang nga', 'phang-nga', 'takuapa'], cc: 'TH', town: 'Phuket', airport: 'HKT' },
    { keys: ['krabi'], cc: 'TH', town: 'Krabi', airport: 'KBV' },
    { keys: ['koh samui', 'samui', 'surat thani'], cc: 'TH', town: 'Koh Samui', airport: 'USM' },
    { keys: ['chiang mai'], cc: 'TH', town: 'Chiang Mai', airport: 'CNX' },
    { keys: ['khon kaen'], cc: 'TH', town: 'Khon Kaen', airport: 'KKC' },
    { keys: ['hua hin', 'prachuap', 'prachaubkirikhan', 'prachuabkirikhan', 'cha am', 'phetchaburi', 'petchburi'], cc: 'TH', town: 'Hua Hin', airport: 'BKK' },
    { keys: ['chonburi', 'chon buri', 'sriracha', 'siracha', 'pattaya', 'bang lamung', 'banglamung', 'sattahip', 'ban bueng', 'banbung'], cc: 'TH', town: 'Pattaya', airport: 'BKK' },
    { keys: ['rayong'], cc: 'TH', town: 'Rayong', airport: 'BKK' },
    { keys: ['chanthaburi'], cc: 'TH', town: 'Chanthaburi', airport: 'BKK' },
    {
        keys: ['nakhon ratchasima', 'nakornratchasima', 'nakhonratchasima', 'nakhonrachasrima', 'pak chong', 'pakchong', 'khao yai'],
        cc: 'TH', town: 'Khao Yai', airport: 'BKK', stay: 'Pak Chong',
    },
    {
        keys: [
            'bangkok', 'krung thep', 'pathum thani', 'pathumthani', 'patumthani', 'pathumtani', 'samut prakan',
            'samutprakarn', 'samut prakhan', 'samut prakarn', 'bangna', 'samut sakhon', 'nakhon pathom', 'nakornpathom',
            'nonthaburi', 'ayutthaya', 'chachoengsao', 'nakhon nayok', 'saraburi', 'prachin buri', 'kabin buri',
        ],
        cc: 'TH', town: 'Bangkok', airport: 'BKK',
    },

    // Vietnam: the far south and the coast first, then the provinces around each city.
    { keys: ['da nang', 'hoi an', 'hoa vang', 'ngu hanh son', 'dien ban', 'duy nghia', 'thang an', 'quang nam'], cc: 'VN', town: 'Da Nang', airport: 'DAD' },
    { keys: ['hue'], cc: 'VN', town: 'Hue', airport: 'HUI' },
    { keys: ['khanh hoa', 'nha trang', 'cam ranh'], cc: 'VN', town: 'Nha Trang', airport: 'CXR' },
    { keys: ['lam dong', 'da lat', 'don duong'], cc: 'VN', town: 'Da Lat', airport: 'DLI' },
    { keys: ['ho chi minh', 'binh duong', 'dong nai', 'long thanh', 'tay ninh', 'ho tram', 'vung tau'], cc: 'VN', town: 'Ho Chi Minh City', airport: 'SGN' },
    { keys: ['hai phong', 'quang ninh', 'ha long', 'tuan chau'], cc: 'VN', town: 'Hai Phong', airport: 'HPH' },
    { keys: ['ha noi', 'hanoi', 'bac ninh', 'phu tho', 'vinh phuc', 'ninh binh', 'lao cai', 'sapa', 'yen bai'], cc: 'VN', town: 'Hanoi', airport: 'HAN' },
];

const COUNTRY_CODES: Record<string, string> = {
    malaysia: 'MY', singapore: 'SG', brunei: 'BN', indonesia: 'ID', thailand: 'TH', vietnam: 'VN',
    philippines: 'PH', japan: 'JP', 'south korea': 'KR',
};
const COUNTRY_NAMES: Record<string, string> = {
    MY: 'Malaysia', SG: 'Singapore', BN: 'Brunei', ID: 'Indonesia', TH: 'Thailand', VN: 'Vietnam',
};

/** Lower case, accents and the Vietnamese đ taken off, and anything but letters and digits a space. */
export function placeWords(text: string): string {
    const plain = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    return ` ${plain} `;
}

/** "Thailand" → "TH" for the countries golf is sold in; null for any other. */
export function countryCodeFor(country: string): string | null {
    return COUNTRY_CODES[country.trim().toLowerCase()] ?? null;
}

/**
 * The area a course is in, from its town first and then its address. The country the course is
 * filed under must agree, except that an address ending in another country's name wins: that is how
 * Deemples' Batam courses, filed under Malaysia, are told apart.
 */
export function tripPlace(course: { city: string; country: string; address?: string | null }): TripPlace | null {
    const address = course.address ?? '';
    const addressCountry = Object.keys(COUNTRY_CODES).find((name) => placeWords(address).trimEnd().endsWith(` ${name}`));
    const allowed = new Set([countryCodeFor(course.country), addressCountry ? COUNTRY_CODES[addressCountry] : null].filter(Boolean));
    const town = placeWords(course.city);
    const all = placeWords(`${course.city} ${address}`);

    const fits = (area: Area, text: string) => allowed.has(area.cc) && area.keys.some((key) => text.includes(placeWords(key)));
    const area = AREAS.find((a) => a.first && fits(a, all))
        ?? AREAS.find((a) => !a.first && fits(a, town))
        ?? AREAS.find((a) => !a.first && fits(a, all));
    if (!area) return null;

    const known = area.airport ? AIRPORTS[area.airport] : null;
    return {
        airport:     known && area.airport ? { code: area.airport, ...known } : null,
        town:        area.town,
        stay:        area.stay ?? area.town,
        ferry:       !!area.ferry,
        countryCode: area.cc,
        country:     COUNTRY_NAMES[area.cc] ?? course.country,
    };
}

/** "Kuala Lumpur (KUL)", the way the flight search names an airport. */
export const airportTitle = (a: TripAirport) => `${a.city} (${a.code})`;
