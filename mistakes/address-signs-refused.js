export default {
  title: 'Address fields refuse punctuation and non-English letters',
  says: 'Please enter a valid address.',
  why: 'An address can contain more than English letters and digits. Singapore Post shows unit numbers with a # and a hyphen, for example. A restricted field rejects those details even though they tell the delivery service where to go.',
  instead: 'Accept address text in Unicode, including punctuation. Offer separate address lines if helpful, and validate particular fields only when their local format is known.',
  form: '<label>Address <input autocomplete="address-line1" pattern="[A-Za-z0-9 ,.]+"></label>',
  fix: '<label>Address line 1 <input name="address" autocomplete="address-line1" required></label>',
  sources: [
    'https://www.w3.org/International/questions/qa-address-formats',
    'https://www.singpost.com/sites/default/files/2024-06/Parcel%2520Packing%2520Guide%2520Booklet_V202405_ver7.pdf#page=12'
  ],
  by: ['Murtuza-Chawala']
}
