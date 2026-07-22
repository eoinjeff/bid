# NOTE: this build will not succeed until `com.astralanguage:astra-core` is
# resolvable from a repository reachable during the Maven build (local .m2
# baked into the image, or an internal Maven repo added to settings.xml).
# See README.md "Getting astra-core". The image definition below is written
# as if that dependency were already available.

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml ./
COPY src ./src
RUN mvn -B package -DskipTests

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/target/astra-auction-jar-with-dependencies.jar ./astra-auction.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "astra-auction.jar"]
