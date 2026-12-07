/** Store contact details — single source of truth used across the site and on printed invoices. */
export const STORE = {
  name: 'Aaditya Pharmex',
  tagline: 'Online Medicine Catalogue',
  location: 'Chennai, Tamil Nadu',
  addressLines: [
    '1/2, Gnanambal Garden 2nd St, Vasantha Nagar,',
    'Nagammiyar Nagar, Ayanavaram, Chennai, Tamil Nadu 600023',
  ],
  area: 'Ayanavaram',
  city: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600023',
  phone: '098841 40333',
  phoneHref: 'tel:+919884140333',
  emails: ['haditya@gmail.com', 'apxaditya@hotmail.com'],
} as const

/** Full address on a single line. */
export const STORE_ADDRESS = STORE.addressLines.join(' ')

/** Address used for the map / directions search. */
export const STORE_MAP_QUERY = `${STORE.name}, ${STORE_ADDRESS}`
