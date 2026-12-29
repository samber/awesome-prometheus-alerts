while (true) {
  sc.parallelize(1 to 10000, 4).map(x => (x % 10, x)).reduceByKey(_ + _).count()
  Thread.sleep(1000)
}
