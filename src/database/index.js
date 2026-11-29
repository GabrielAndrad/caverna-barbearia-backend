require("dotenv").config();
const mongoose = require('mongoose')

mongoose.connect(
  process.env.MONGO_URL,
  {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    family: 4
  }
).then(() => {
  console.log('Mongo connected')
}).catch((err) => {
  console.error('Mongo connection error:', err.message)
})

mongoose.Promise = global.Promise

module.exports = mongoose