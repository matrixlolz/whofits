export default {
  title: 'Address fields refuse punctuation and non-English letters',
  says: 'Please enter a valid address.',
  why: 'An address can contain more than English letters and digits. Singapore writes flats with a # and a hyphen, for example: # 13-37 is apartment 37 on floor 13. A restricted field rejects those details even though they tell the delivery service where to go.',
  instead: 'Accept address text in Unicode, including punctuation. Offer separate address lines if helpful, and validate particular fields only when their local format is known.',
  form: '<label>Address <input autocomplete="address-line1" pattern="[A-Za-z0-9 ,.]+"></label>',
  fix: '<label>Address line 1 <input name="address" autocomplete="address-line1" required></label>',
  sources: [
    'https://www.w3.org/International/questions/qa-address-formats',
    'https://www.upu.int/UPU/media/upu/PostalEntitiesFiles/addressingUnit/sgpEn.pdf'
  ],
  by: ['Murtuza-Chawala']
}
