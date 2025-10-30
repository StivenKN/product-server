import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import csv from 'csv-parser'
import { Readable } from 'stream'
import mongoose from 'mongoose'
import { MongoClient, ObjectId } from 'mongodb'

const STRING = 'mongodb+srv://testing:testing123@cluster0.cjup8v7.mongodb.net/?appName=Cluster0'

const client = new MongoClient(STRING)

type Variables = {
  db: mongoose.mongo.Db
}

const app = new Hono<{ Variables: Variables }>()

app.use('*', async (c, next) => {
  try {
    await client.connect()
    c.set('db', client.db('product'))
    await next()
  } catch (error) {
    return c.json({ error: 'Connection error' })
  }
})

app.use('/api/*', cors())

app.get('/api/v1/products', async (c) => {
  try {
    const db = c.get('db')
    const collection = db.collection('product')

    const products = await collection.find().toArray()

    return c.json({
      data: products
    })
  } catch (error) {
    return c.json({
      message: 'Error getting data'
    })
  }
})

app.patch('/api/v1/products/:id', async (c) => {
  try {
    const body = await c.req.json()
    const db = c.get('db')
    const collection = db.collection('product')

    const id = new ObjectId(c.req.param('id'))
    const edited = await collection.updateOne(
      { _id: id },
      { $set: body }
    )

    return c.json({
      data: edited.upsertedId,
      message: 'ok'
    })
  } catch (error) {
    return c.json({
      message: 'Error getting data'
    })
  }
})

app.delete('/api/v1/products/:id', async (c) => {
  try {
    const db = c.get('db')
    const collection = db.collection('product')

    const id = new ObjectId(c.req.param('id'))

    const deleted = await collection.deleteOne({
      _id: id
    })

    return c.json({
      message: 'Removed: ' + deleted.deletedCount
    })
  } catch (error) {
    return c.json({
      message: 'Error deleting data'
    })
  }
})

app.post('/api/v1/products/upload', async (c) => {
  const body = await c.req.parseBody()

  const db = c.get('db')
  const collection = db.collection('product')

  const file = body['file'] as File

  if (!file) {
    throw new HTTPException(400, { message: 'Something gone wrong! :(' })
  }

  const results: Array<{ nombre: string, descripcion: string, precioUnitario: string }> = []

  const fileBuffer = await file.arrayBuffer()

  const buffer = Buffer.from(fileBuffer)

  const readStream = Readable.from(buffer)

  readStream
    .pipe(csv())
    .on('data', (data) => results.push(data))
    .on('end', async () => {
      const dbData = results.map(item => ({
        nombre: item.nombre,
        descripcion: item.descripcion,
        precio_unitario: Number(item.precioUnitario)
      }))

      await collection.insertMany(dbData)
    })

  return c.json({
    message: 'Colletions created!'
  }, 201)
})

app.notFound((c) => {
  return c.text('Not found')
})


serve({
  fetch: app.fetch,
  port: 3001
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
