const express = require('express')
const path = require('path')
const bcrypt = require('bcrypt')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const jwt = require('jsonwebtoken')
const app = express()

app.use(express.json())
const dbPath = path.join(__dirname, 'covid19IndiaPortal.db')

let db = null

const initializeDBAndServer = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('Server Running at http://localhost:3000/')
    })
  } catch (e) {
    console.log(`DB Error : ${e.message}`)
    process.exit(1)
  }
}

initializeDBAndServer()

const authenticateToken = (request, response, next) => {
  let jwtToken
  const authHeader = request.headers['authorization']
  if (authHeader !== undefined) {
    jwtToken = authHeader.split(' ')[1]
  }
  if (jwtToken === undefined) {
    response.status(401)
    response.send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'MY_SECRET_TOKEN', async (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        request.username = payload.username
        next()
      }
    })
  }
}

app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const selectedUserQuery = `SELECT * FROM user WHERE username='${username}'`
  const dbUser = await db.get(selectedUserQuery)
  if (dbUser === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const isPasswordMatched = await bcrypt.compare(password, dbUser.password)
    if (isPasswordMatched) {
      const payload = {
        username: username,
      }
      const jwtToken = jwt.sign(payload, 'MY_SECRET_TOKEN')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  }
})

app.get('/states/', authenticateToken, async (request, response) => {
  const allStatesQuery = `SELECT * FROM state ORDER BY state_id`
  const states = await db.all(allStatesQuery)
  response.send(
    states.map(each => ({
      stateId: each.state_id,
      stateName: each.state_name,
      population: each.population,
    })),
  )
})

app.get('/states/:stateId/', authenticateToken, async (request, response) => {
  const {stateId} = request.params
  const stateByIdQuery = `SELECT * FROM state WHERE state_id = ${stateId}`
  const stateById = await db.get(stateByIdQuery)
  response.send({
    stateId: stateById.state_id,
    stateName: stateById.state_name,
    population: stateById.population,
  })
})

app.post('/districts/', authenticateToken, async (request, response) => {
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const districtAddQuery = `INSERT INTO district (district_name,state_id,cases,cured,active,deaths)
   VALUES ('${districtName}',${stateId},${cases},${cured},${active},${deaths})`
  await db.run(districtAddQuery)
  response.send('District Successfully Added')
})

app.get(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params
    const districtByIdQuery = `SELECT * FROM district WHERE district_id =${districtId}`
    const districtById = await db.get(districtByIdQuery)
    response.send({
      districtId: districtById.district_id,
      districtName: districtById.district_name,
      stateId: districtById.state_id,
      cases: districtById.cases,
      cured: districtById.cured,
      active: districtById.active,
      deaths: districtById.deaths,
    })
  },
)

app.delete(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params
    const districtDeleteQuery = `DELETE FROM district WHERE district_id=${districtId}`
    await db.run(districtDeleteQuery)
    response.send('District Removed')
  },
)

app.put(
  '/districts/:districtId/',
  authenticateToken,
  async (request, response) => {
    const {districtId} = request.params
    const {districtName, stateId, cases, cured, active, deaths} = request.body
    const districtUpdateQuery = `UPDATE district SET district_name='${districtName}',state_id=${stateId},cases=${cases},cured=${cured},active=${active},deaths=${deaths} WHERE district_id=${districtId}`
    await db.run(districtUpdateQuery)
    response.send('District Details Updated')
  },
)

app.get(
  '/states/:stateId/stats/',
  authenticateToken,
  async (request, response) => {
    const {stateId} = request.params
    const stateStatsQuery = `SELECT SUM(cases) AS totalCases, SUM(cured) AS totalCured, SUM(active) AS totalActive, 
    SUM(deaths) AS totalDeaths FROM district WHERE state_id=${stateId}`
    const stateStats = await db.get(stateStatsQuery)
    response.send(stateStats)
  },
)

module.exports = app
