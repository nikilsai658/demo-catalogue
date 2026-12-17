/** Store contact details — single source of truth used across the site and on printed invoices. */
export const STORE = {
  name: 'MAPEX',
  tagline: 'Pharmaceutical Products Catalogue',
  location: 'Bikaner, Rajasthan',
  addressLines: [
    'Near Geeta Ramayan Pathshala, Inside Dharm Nagar Dwar,',
    'Shahar, Bikaner (RJ), India – 334 001',
  ],
  area: 'Shahar',
  city: 'Bikaner',
  state: 'Rajasthan',
  pincode: '334001',
  phone: 'Not provided',
  phoneHref: '',
  emails: ['Not provided', 'Not provided'],
} as const

/** Full address on a single line. */
export const STORE_ADDRESS = STORE.addressLines.join(' ')

/** Address used for the map / directions search. */
export const STORE_MAP_QUERY = `${STORE.name}, ${STORE_ADDRESS}`
